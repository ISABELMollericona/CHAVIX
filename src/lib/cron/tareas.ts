/** Lógica de las tareas programadas (ports de app/Console/Commands). Cada endpoint de /api/cron/* delega aquí. */
import { and, eq, isNull, lt, gt, sql } from "drizzle-orm";
import { db } from "@/db";
import { siatConfig, siatEventos, siatPaquetes as siatPaquetesT, lotesMedicamentos, stockLote, configuraciones } from "@/db/schema";
import { ambienteActivo } from "@/lib/siat/config";
import { renovarCufd } from "@/lib/siat/credenciales";
import { verificarComunicacion } from "@/lib/siat/operaciones-soap";
import { sincronizarTodo } from "@/lib/siat/sincronizacion";
import { registrarAuditoria } from "@/lib/audit";

async function config(clave: string, def = "") {
  const [r] = await db.select({ v: configuraciones.valor }).from(configuraciones).where(eq(configuraciones.clave, clave)).limit(1);
  return r?.v ?? def;
}

/** Contingencia = hay un evento significativo abierto (sin fecha fin). */
export async function fueraDeLinea(): Promise<boolean> {
  return (await import("@/lib/siat/modo-emision")).estaFueraDeLinea();
}

/** siat:renovar-cufd --margen=60 (renueva solo los CUFD que vencen dentro del margen; congelado en contingencia). */
export async function renovarCufdProximos(margenMin = 60, forzar = false) {
  if (!forzar && (await fueraDeLinea())) return { omitido: "Contingencia activa: CUFD congelado" };
  const filas = await db.select().from(siatConfig)
    .where(and(eq(siatConfig.activo, true), eq(siatConfig.codigoAmbiente, ambienteActivo())));
  const limite = Date.now() + margenMin * 60_000;
  let renovados = 0, vigentes = 0, errores = 0;
  const detalles: unknown[] = [];
  for (const f of filas) {
    const vence = f.fechaVigenciaCufd?.getTime() ?? 0;
    if (!forzar && f.cufd?.trim() && vence > limite) { vigentes++; continue; }
    const r = await renovarCufd(f);
    if (r.success) renovados++; else errores++;
    detalles.push({ pv: f.codigoPuntoVenta, ok: r.success, mensaje: r.mensaje });
  }
  return { total: filas.length, renovados, vigentes, errores, detalles };
}

/** siat:sincronizar-catalogos --force (diario). Larga duración: el endpoint usa maxDuration=300. */
export async function sincronizarCatalogosSiat() {
  const [f] = await db.select().from(siatConfig).where(and(eq(siatConfig.activo, true), eq(siatConfig.codigoAmbiente, ambienteActivo()))).limit(1);
  const resultados = await sincronizarTodo(Number(f?.codigoPuntoVenta ?? 0), null);
  return { resultados };
}

/**
 * siat:verificar-comunicacion: registra las ventanas cerradas pendientes; si seguimos en contingencia y toca chequear,
 * verifica la comunicación; si se recuperó vuelve EN LÍNEA (cierra la ventana real) y registra el evento significativo.
 */
export async function verificarComunicacionSiat(forzar = false) {
  if ((await config("siat_simular_desconexion", "0")) === "1") return { omitido: "Modo Inspección SIAT activo" };
  const modo = await import("@/lib/siat/modo-emision");
  const { registrarVentanasPendientes } = await import("@/lib/siat/eventos");
  const res: Record<string, unknown> = {};
  res.ventanasPrevias = (await registrarVentanasPendientes().catch((e) => [{ success: false, error: (e as Error).message }])).length;
  if (!(await modo.estaFueraDeLinea())) return { estado: "EN_LINEA", ...res };
  const est = await modo.estado();
  if (!forzar && !(await modo.debeReintentarConexion())) return { estado: "FUERA_DE_LINEA", nota: "Aún no toca el próximo chequeo", proximo_chequeo: est.proximo_chequeo, ...res };
  if (!(await modo.intentarVolverEnLinea(true))) return { estado: "FUERA_DE_LINEA", mensaje: "SIAT sigue sin responder", excede_2_horas: est.excede_2_horas, ...res };
  const registradas = await registrarVentanasPendientes().catch((e) => [{ success: false, error: (e as Error).message }]);
  return { estado: "RECUPERADA", eventosRegistrados: registradas, ...res };
}

/** lotes:update-vencimientos (no estaba en el schedule original; se programa diario). */
export async function actualizarLotesVencimientos() {
  const hoy = new Date(Date.now() - 4 * 3600_000).toISOString().slice(0, 10);
  const vencidos = await db.update(lotesMedicamentos).set({ estado: "VENCIDO", fechaDescarte: new Date() })
    .where(and(lt(lotesMedicamentos.fechaVencimiento, hoy), eq(lotesMedicamentos.estado, "ACTIVO"), gt(lotesMedicamentos.cantidadActual, 0)))
    .returning({ id: lotesMedicamentos.id });
  const agotados = await db.update(lotesMedicamentos).set({ estado: "AGOTADO" })
    .where(and(eq(lotesMedicamentos.cantidadActual, 0), eq(lotesMedicamentos.estado, "ACTIVO"))).returning({ id: lotesMedicamentos.id });
  await db.execute(sql`UPDATE lotes_medicamentos lm SET cantidad_actual = COALESCE((SELECT SUM(cantidad_disponible) FROM stock_lote WHERE id_lote = lm.id AND activo), 0)
    WHERE lm.estado <> 'INACTIVO' AND EXISTS (SELECT 1 FROM stock_lote WHERE id_lote = lm.id AND activo)`);
  // Las filas vacías no se borran: se inactivan.
  const limpiados = await db.update(stockLote).set({ activo: false, updatedAt: new Date() })
    .where(and(eq(stockLote.activo, true), eq(stockLote.cantidadDisponible, 0), eq(stockLote.cantidadVendida, 0), eq(stockLote.cantidadReservada, 0))).returning({ id: stockLote.id });
  const proximos: any = await db.execute(sql`SELECT count(*)::int AS n FROM lotes_medicamentos WHERE estado='ACTIVO' AND fecha_vencimiento BETWEEN (now() AT TIME ZONE 'America/La_Paz')::date AND (now() AT TIME ZONE 'America/La_Paz')::date + 30`);
  await registrarAuditoria({ modulo: "inventario", tabla: "lotes_medicamentos", accion: "CRON_VENCIMIENTOS", despues: { vencidos: vencidos.length, agotados: agotados.length } });
  return { vencidos: vencidos.length, agotados: agotados.length, stockVaciosInactivados: limpiados.length, proximosAVencer30d: (proximos.rows ?? proximos)[0]?.n ?? 0 };
}

/** Alertas de vencimiento/stock por correo al administrador (ALERTAS_EMAIL). Reusa lib/mail. */
export async function alertasInventario() {
  const { enviarCorreo, smtpConfigurado } = await import("@/lib/mail/enviar");
  const venc: any = await db.execute(sql`SELECT p.nombre_comercial AS producto, lm.numero_lote AS lote, lm.cantidad_actual AS cantidad, lm.fecha_vencimiento AS vence
    FROM lotes_medicamentos lm JOIN productos p ON p.id = lm.id_producto
    WHERE lm.estado='ACTIVO' AND lm.cantidad_actual>0 AND lm.fecha_vencimiento BETWEEN (now() AT TIME ZONE 'America/La_Paz')::date AND (now() AT TIME ZONE 'America/La_Paz')::date + 30 ORDER BY lm.fecha_vencimiento LIMIT 50`);
  const filas = (venc.rows ?? venc) as any[];
  const para = process.env.ALERTAS_EMAIL;
  if (!filas.length) return { proximos: 0 };
  if (!para || !smtpConfigurado()) return { proximos: filas.length, correo: "omitido (ALERTAS_EMAIL/SMTP sin configurar)" };
  const html = `<style>@media screen and (max-width:1023.98px){.cx-mail{width:100%!important;max-width:100%!important;box-sizing:border-box!important}.cx-t{width:100%!important}.cx-t td{word-break:break-word}}</style><div class="cx-mail" style="font-family:Arial,sans-serif;font-size:14px"><p><strong>Lotes próximos a vencer (30 días)</strong></p><table class="cx-t" cellpadding="6" style="border-collapse:collapse">${
    filas.map((f) => `<tr><td style="border:1px solid #ddd">${f.producto}</td><td style="border:1px solid #ddd">${f.lote}</td><td style="border:1px solid #ddd">${f.cantidad}</td><td style="border:1px solid #ddd">${f.vence}</td></tr>`).join("")}</table></div>`;
  const r = await enviarCorreo({ para, asunto: `Alerta: ${filas.length} lote(s) próximos a vencer`, html });
  return { proximos: filas.length, correo: r.ok ? "enviado" : r.error };
}

/**
 * siat:enviar-paquetes-pendientes y siat:solucionador dependen de PaqueteService/SolucionadorPaquetesService,
 * que migra el módulo 5 (SIAT). Se dejan como ganchos: cuando exista src/lib/siat/paquetes.ts, llamarlo aquí.
 */
export async function enviarPaquetesPendientes() {
  if (await fueraDeLinea()) return { omitido: "Fuera de línea: no se envían paquetes" };
  const { enviarPaquete } = await import("@/lib/siat/paquetes");
  const filas = ((await db.execute(sql`SELECT id FROM siat_paquetes WHERE estado_paquete = 'pendiente' ORDER BY id LIMIT 20`)) as any).rows ?? [];
  const res: unknown[] = [];
  for (const f of filas) { try { res.push({ id: f.id, ...(await enviarPaquete(Number(f.id))) }); } catch (e) { res.push({ id: f.id, error: (e as Error).message }); } }
  return { paquetesPendientes: filas.length, resultados: res };
}
export async function solucionadorPaquetes(minutos = 30, aplicar = true, enviar = true) {
  const sol = await import("@/lib/siat/solucionador");
  const diag = await sol.ejecutar(aplicar, { minutos });
  const envio = aplicar && enviar && !(await fueraDeLinea()) ? await sol.validarRecibidos(minutos) : undefined;
  return { ...diag, envio };
}
