/** Port de CuisCufdService / CufdRenovacionService / CuisService: CUIS y CUFD por punto de venta. */
import { and, desc, eq, ne } from "drizzle-orm";
import { db } from "@/db";
import { siatConfig, siatCuis, siatCufd, cuis as cuisTbl, cufd as cufdLegacy, siatCufdRenovaciones } from "@/db/schema";
import { cargarCredenciales } from "./credenciales-bd";
import { ambienteActivo, codigoSistema, modalidad } from "./config";
import { solicitarCuis, solicitarCufd } from "./operaciones-soap";
import { textoMensajes } from "./soap";
import { parseFechaSiat } from "./tiempo";
import { registrarAuditoria } from "@/lib/audit";
import { actividadConfigurada } from "@/lib/nucleo/actividad";
import { siatParams } from "./config";

export const MARGEN_TOLERANCIA_MIN = 30;
export type FilaConfig = typeof siatConfig.$inferSelect;
export type CfgCompleta = {
  cuis: string; cufd: string; codigoControlCufd: string; nit: string; codigoAmbiente: number; codigoSucursal: number;
  codigoModalidad: number; codigoPuntoVenta: number; configId: number;
};

export async function filaConfig(pv: number | null = null, sucursal: number | null = null): Promise<FilaConfig | null> {
  await cargarCredenciales();
  const amb = ambienteActivo();
  const conds = [eq(siatConfig.activo, true), eq(siatConfig.codigoAmbiente, amb)];
  if (pv !== null) conds.push(eq(siatConfig.codigoPuntoVenta, String(pv)));
  if (sucursal !== null) conds.push(eq(siatConfig.codigoSucursal, String(sucursal)));
  const [f] = await db.select().from(siatConfig).where(and(...conds)).orderBy(desc(siatConfig.id)).limit(1);
  return f ? conActividad(f) : null;
}

/** La actividad económica sale de Configuraciones; si está vacía, la que ya tenía el punto de venta. */
async function conActividad(f: FilaConfig): Promise<FilaConfig> {
  return { ...f, actividadEconomica: (await actividadConfigurada()) || f.actividadEconomica || siatParams.actividadEconomica() };
}

/** Fila de un punto de venta aunque no sea el seleccionado para facturar (`activo` marca solo ese), para renovar su CUIS/CUFD. */
export async function filaDelPuntoVenta(pv: number): Promise<FilaConfig | null> {
  await cargarCredenciales();
  const [f] = await db.select().from(siatConfig)
    .where(and(eq(siatConfig.codigoAmbiente, ambienteActivo()), eq(siatConfig.codigoPuntoVenta, String(pv))))
    .orderBy(desc(siatConfig.activo), desc(siatConfig.id)).limit(1);
  return f ? conActividad(f) : null;
}

const vigente = (d: Date | null | undefined, margenMin = MARGEN_TOLERANCIA_MIN) =>
  !!d && d.getTime() + margenMin * 60_000 > Date.now();

/** Devuelve CUIS + CUFD vigentes del PV (renueva el CUFD si venció). null si no hay configuración utilizable. */
export async function obtenerConfiguracionCompleta(pv: number | null = null, sucursal: number | null = null): Promise<CfgCompleta | null> {
  const fila = await filaConfig(pv, sucursal);
  if (!fila || !fila.cuis?.trim()) return null;
  if (fila.fechaVigenciaCuis && fila.fechaVigenciaCuis.getTime() < Date.now()) return null; // CUIS vencido: operación bloqueada

  let cufd = "", control = "";
  if (fila.cufd?.trim() && vigente(fila.fechaVigenciaCufd)) { cufd = fila.cufd.trim(); control = String(fila.codigoControl ?? "").trim(); }
  if (!cufd) {
    const [r] = await db.select().from(siatCufd).where(and(eq(siatCufd.estado, "ACTIVO"), eq(siatCufd.nit, String(fila.nit)),
      eq(siatCufd.codigoPuntoVenta, String(fila.codigoPuntoVenta)))).orderBy(desc(siatCufd.id)).limit(1);
    if (r?.codigo && r.fechaVigencia && vigente(new Date(r.fechaVigencia + "T23:59:59-04:00"))) { cufd = r.codigo.trim(); control = String(r.codigoControl ?? "").trim(); }
  }
  if (!cufd) {
    const ren = await renovarCufd(fila);
    if (ren.success) { cufd = ren.cufd!; control = ren.codigoControl!; }
  }
  return {
    cuis: fila.cuis.trim(), cufd, codigoControlCufd: control, nit: String(fila.nit), codigoAmbiente: ambienteActivo(),
    codigoSucursal: Number(fila.codigoSucursal ?? 0), codigoModalidad: fila.codigoModalidad ?? modalidad(),
    codigoPuntoVenta: Number(fila.codigoPuntoVenta ?? 0), configId: fila.id,
  };
}

const soloFecha = (d: Date) => d.toISOString().slice(0, 10);

/** Solicita un CUFD nuevo, valida el formato y lo guarda (siat_config, siat_cufd, cufd, renovaciones). */
export async function renovarCufd(fila: FilaConfig, usuarioId?: number | null): Promise<{ success: boolean; cufd?: string; codigoControl?: string; vigencia?: Date; mensaje: string }> {
  const pv = Number(fila.codigoPuntoVenta ?? 0), suc = Number(fila.codigoSucursal ?? 0);
  const anterior = fila.cufd?.trim() ?? "";
  const fallo = async (error: string) => {
    await db.insert(siatCufdRenovaciones).values({ cufdAnterior: anterior, cufdNuevo: "ERROR", fechaVigenciaAnterior: fila.fechaVigenciaCufd, fechaVigenciaNueva: new Date(),
      codigoPuntoVenta: pv, codigoSucursal: suc, estado: "error", error, usuarioId: usuarioId ?? null });
    return { success: false, mensaje: error };
  };
  if (!fila.cuis?.trim()) return fallo("No hay CUIS disponible para renovar CUFD");
  if (fila.codigoAmbiente != null && Number(fila.codigoAmbiente) !== ambienteActivo())
    return fallo(`La configuración del punto de venta es del ambiente ${fila.codigoAmbiente} y el ambiente SIAT activo es ${ambienteActivo()}.`);
  let r: any, ultimo = "";
  for (let intento = 1; intento <= 3; intento++) {
    try {
      r = await solicitarCufd({ nit: fila.nit!, cuis: fila.cuis.trim(), codigoSucursal: suc, codigoPuntoVenta: pv, codigoModalidad: fila.codigoModalidad ?? modalidad() });
      if (!r?.codigo) throw new Error(textoMensajes(r) || "Respuesta inválida del SIAT");
      if (r.codigo.length < 40 || r.codigo.length > 80) throw new Error(`CUFD con longitud inválida: ${r.codigo.length} caracteres`);
      if (!/^[A-Za-z0-9]+$/.test(r.codigo)) throw new Error("CUFD recibido con formato inválido (posible respuesta corrupta del piloto SIAT)");
      break;
    } catch (e) { ultimo = (e as Error).message; r = null; }
  }
  if (!r) return fallo(ultimo);
  const vigencia = parseFechaSiat(r.fechaVigencia) ?? new Date(Date.now() + 24 * 3600_000);
  const codigo = String(r.codigo), control = String(r.codigoControl ?? "");
  await db.insert(cufdLegacy).values({ cufd: codigo, cuis: fila.cuis, fechaVigencia: vigencia, nit: fila.nit, codigoControl: control, respuestaCompleta: r, activo: true })
    .onConflictDoUpdate({ target: cufdLegacy.cufd, set: { codigoControl: control, fechaVigencia: vigencia, activo: true, updatedAt: new Date() } });
  await db.update(siatCufd).set({ estado: "INACTIVO", updatedAt: new Date() })
    .where(and(eq(siatCufd.estado, "ACTIVO"), eq(siatCufd.nit, String(fila.nit)), eq(siatCufd.codigoPuntoVenta, String(pv)), ne(siatCufd.codigo, codigo)));
  await db.insert(siatCufd).values({ codigo, codigoControl: control, fechaInicio: soloFecha(new Date()), fechaVigencia: soloFecha(vigencia), estado: "ACTIVO",
    nit: String(fila.nit), codigoPuntoVenta: String(pv), codigoSucursal: String(suc), respuestaSiat: r, usuarioId: usuarioId ?? null })
    .onConflictDoUpdate({ target: siatCufd.codigo, set: { codigoControl: control, fechaVigencia: soloFecha(vigencia), estado: "ACTIVO", updatedAt: new Date() } });
  await db.update(siatConfig).set({ cufdAnterior: anterior || null, cufd: codigo, codigoControl: control, fechaVigenciaCufd: vigencia, updatedAt: new Date() }).where(eq(siatConfig.id, fila.id));
  await db.insert(siatCufdRenovaciones).values({ cufdAnterior: anterior, cufdNuevo: codigo, codigoControlNuevo: control, fechaVigenciaAnterior: fila.fechaVigenciaCufd,
    fechaVigenciaNueva: vigencia, codigoPuntoVenta: pv, codigoSucursal: suc, estado: "completada", mensaje: "CUFD renovado", usuarioId: usuarioId ?? null });
  await registrarAuditoria({ idUsuario: usuarioId, modulo: "siat", tabla: "siat_config", registroId: fila.id, accion: "RENOVAR_CUFD", antes: { cufd: anterior ? anterior.slice(0, 10) + "…" : null }, despues: { vigencia } });
  return { success: true, cufd: codigo, codigoControl: control, vigencia, mensaje: "CUFD renovado" };
}

/** Solicita un CUIS nuevo (o el vigente) y lo guarda: historial `cuis`, `siat_cuis` y `siat_config`. */
export async function renovarCuis(fila: FilaConfig, usuarioId?: number | null) {
  const pv = Number(fila.codigoPuntoVenta ?? 0), suc = Number(fila.codigoSucursal ?? 0);
  let r: any;
  try { r = await solicitarCuis({ nit: fila.nit!, codigoSucursal: suc, codigoPuntoVenta: pv, codigoModalidad: fila.codigoModalidad ?? modalidad() }); }
  catch (e) {
    await db.insert(cuisTbl).values({ nit: fila.nit, codigoAmbiente: ambienteActivo(), codigoSistema: codigoSistema(), codigoSucursal: suc, codigoPuntoVenta: pv, transaccionExitosa: false, errorDetalle: (e as Error).message, usuarioId: usuarioId ?? null });
    return { success: false as const, error: (e as Error).message };
  }
  const ok = r?.transaccion === true && !!r?.codigo;
  const vigencia = parseFechaSiat(r?.fechaVigencia);
  await db.insert(cuisTbl).values({ nit: fila.nit, codigoAmbiente: ambienteActivo(), codigoModalidad: fila.codigoModalidad ?? modalidad(), codigoSistema: codigoSistema(),
    codigoSucursal: suc, codigoPuntoVenta: pv, codigoCuis: r?.codigo ?? null, fechaVigencia: vigencia, fechaExpiracion: vigencia, transaccionExitosa: ok,
    mensajeRespuesta: textoMensajes(r), respuestaSoap: r ?? null, errorDetalle: ok ? null : textoMensajes(r), usuarioId: usuarioId ?? null });
  if (!ok) return { success: false as const, error: textoMensajes(r) || "El SIAT no devolvió CUIS" };
  const codigo = String(r.codigo);
  await db.update(siatCuis).set({ estado: "INACTIVO", updatedAt: new Date() }).where(and(eq(siatCuis.estado, "ACTIVO"), eq(siatCuis.nit, String(fila.nit)), ne(siatCuis.codigo, codigo)));
  await db.insert(siatCuis).values({ codigo, nit: String(fila.nit), fechaInicio: soloFecha(new Date()), fechaVigencia: vigencia ? soloFecha(vigencia) : null, estado: "ACTIVO", respuestaSiat: r, usuarioId: usuarioId ?? null })
    .onConflictDoUpdate({ target: siatCuis.codigo, set: { estado: "ACTIVO", fechaVigencia: vigencia ? soloFecha(vigencia) : null, updatedAt: new Date() } });
  await db.update(siatConfig).set({ cuis: codigo, fechaVigenciaCuis: vigencia, codigoSistema: codigoSistema() || fila.codigoSistema, updatedAt: new Date() }).where(eq(siatConfig.id, fila.id));
  await registrarAuditoria({ idUsuario: usuarioId, modulo: "siat", tabla: "siat_config", registroId: fila.id, accion: "RENOVAR_CUIS", despues: { vigencia } });
  return { success: true as const, cuis: codigo, vigencia };
}
