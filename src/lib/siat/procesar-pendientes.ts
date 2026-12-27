/** Envío automático de las facturas fuera de línea al recuperar la conexión. Con la simulación activa no envía nada: lo autoriza el usuario. */
import { desc, isNotNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { siatEventos } from "@/db/schema";
import { verificarComunicacionSiat } from "@/lib/cron/tareas";
import { MOTIVO_CORTE_INTERNET, entradaSimulada, estaFueraDeLinea, establecer, simulandoDesconexion } from "./modo-emision";
import { iniciarEvento, registrarVentanaCerrada } from "./eventos";
import { enviarPaquete, generarPaquete, pendientes, MAX_POR_PAQUETE } from "./paquetes";

const CANDADO = "siat_envio_auto_hasta";

/** Evita que dos pestañas armen paquetes a la vez (caduca solo a los 5 minutos). */
async function tomarCandado() {
  const hasta = new Date(Date.now() + 5 * 60_000).toISOString();
  const r: any = await db.execute(sql`INSERT INTO configuraciones (clave, valor, tipo, grupo) VALUES (${CANDADO}, ${hasta}, 'string', 'siat')
    ON CONFLICT (clave) DO UPDATE SET valor = ${hasta} WHERE configuraciones.valor < ${new Date().toISOString()} RETURNING id`);
  return (r.rows ?? r).length > 0;
}

export async function procesarPendientes(o: { idUsuario?: number | null; req?: Request; inspeccion?: boolean } = {}) {
  // entradaSimulada queda en 1 tras una simulación hasta la siguiente entrada: solo cuenta mientras seguimos fuera de línea
  const simulado = (await simulandoDesconexion()) || ((await estaFueraDeLinea()) && (await entradaSimulada()));
  // Paso 4 del simulador (Configuraciones): lo pide la persona a propósito, así que SÍ envía. El evento ya lo registró el paso 3.
  const manual = simulado && o.inspeccion === true;
  if (simulado && !manual)
    return { success: false, simulado: true, enviados: 0, error: "Modo Inspección (simulación) activo: no se envía nada solo. Autorice el envío desde la pantalla de SIAT." };
  if (!(await tomarCandado())) return { success: false, enviados: 0, error: "Ya hay un envío en curso" };
  try {
    if (!manual) await verificarComunicacionSiat(true); // vuelve en línea y registra el evento significativo si faltaba
    if (!manual && (await estaFueraDeLinea())) return { success: false, enviados: 0, error: "SIAT sigue sin responder" };
    const todas = await pendientes();
    if (!todas.length) return { success: true, enviados: 0, mensaje: "No hay facturas pendientes." };

    const eventos = await db.select().from(siatEventos).where(isNotNull(siatEventos.fechaFinEvento)).orderBy(desc(siatEventos.id));
    const grupos = new Map<string, typeof todas>();
    for (const f of todas) {
      const clave = `${f.codigoDocumentoSector ?? 1}-${f.codigoPuntoVenta ?? 0}`;
      grupos.set(clave, [...(grupos.get(clave) ?? []), f]);
    }
    let enviados = 0;
    const errores: string[] = [];
    for (const [clave, filas] of grupos) {
      const [sector, pv] = clave.split("-").map(Number);
      // Un paquete pertenece a un solo evento: todas sus facturas deben caer dentro de su ventana
      const primeras = filas.slice(0, MAX_POR_PAQUETE);
      const tiempos = primeras.map((f) => (f.fechaGeneracionCuf ?? f.fechaEnvioSiat ?? f.createdAt)?.getTime() ?? Date.now());
      const desde = Math.min(...tiempos), hasta = Math.max(...tiempos);
      const cubren = eventos.filter((e) => desde >= e.fechaInicioEvento.getTime() - 60_000 && hasta <= e.fechaFinEvento!.getTime() + 60_000);
      let idEvento = cubren.find((e) => e.codigoRecepcion)?.id;
      if (!idEvento) {
        // Sin evento ante el SIN se registra aquí mismo; si ya había uno sin registrar se reintenta ese, para no acumular filas
        const r = cubren[0]
          ? await registrarVentanaCerrada(cubren[0], pv)
          : await iniciarEvento({ codigoEvento: MOTIVO_CORTE_INTERNET, pv, inicio: new Date(desde - 30_000), fin: new Date(Math.min(hasta + 30_000, Date.now())),
              cufdEvento: primeras[0].cufdUsado ?? undefined, idUsuario: o.idUsuario, req: o.req });
        if (!r.success) { errores.push(`${filas.length} factura(s) del punto de venta ${pv}: el SIN no registró el evento (${r.error})`); continue; }
        idEvento = r.id_evento;
      }
      const gen = await generarPaquete({ idEvento, sector, pv, idUsuario: o.idUsuario, req: o.req });
      if (!gen.success) { errores.push(gen.error); continue; }
      const env = await enviarPaquete(gen.id_paquete, o);
      if (env.success) enviados += gen.cantidad; else errores.push(env.error ?? "No se pudo enviar el paquete");
    }
    return { success: !errores.length, enviados, error: errores.join(" | ") || undefined };
  } finally {
    await establecer(CANDADO, "");
  }
}
