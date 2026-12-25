/** Eventos significativos (port de EventoSignificativoService). */
import { and, desc, eq, inArray, gte, isNotNull, isNull } from "drizzle-orm";
import { db } from "@/db";
import { q, sql } from "./db";
import { siatEventos } from "@/db/schema";
import { registrarEventoSignificativo } from "./operaciones-soap";
import { filaConfig, obtenerConfiguracionCompleta, renovarCufd } from "./credenciales";
import { textoMensajes } from "./soap";
import { registrarAuditoria } from "@/lib/audit";

export const DESCRIPCION_EVENTO: Record<number, string> = {
  1: "CORTE DEL SERVICIO DE INTERNET", 2: "INACCESIBILIDAD AL SERVICIO WEB DE LA ADMINISTRACIÓN TRIBUTARIA",
  3: "INGRESO A ZONAS SIN INTERNET POR DESPLIEGUE DE PUNTO DE VENTA EN VEHICULOS AUTOMOTORES",
  4: "VENTA EN LUGARES SIN INTERNET", 5: "VIRUS INFORMÁTICO O FALLA DE SOFTWARE", 6: "CAMBIO DE INFRAESTRUCTURA DEL SISTEMA INFORMÁTICO DE FACTURACIÓN O FALLA DE HARDWARE",
  7: "CORTE DE SUMINISTRO DE ENERGÍA ELÉCTRICA",
};
export const descripcionEvento = (c: number) => DESCRIPCION_EVENTO[c] ?? "EVENTO SIGNIFICATIVO";
const fmt = (d: Date) => new Date(d.getTime() - 4 * 3600_000).toISOString().slice(0, 19); // hora de La Paz

/** Registra un evento (ventana de contingencia ya ocurrida) ante el SIN y lo guarda en siat_eventos. */
export async function iniciarEvento(p: { codigoEvento: number; descripcion?: string; pv?: number; inicio: Date; fin: Date; cufdEvento?: string; idUsuario?: number | null; req?: Request }) {
  const pv = p.pv ?? 0;
  const fila = await filaConfig(pv);
  if (!fila) return { success: false as const, error: "Sin configuración SIAT activa para el punto de venta" };
  const cufdEvento = (p.cufdEvento ?? fila.cufd ?? "").trim();
  if (!cufdEvento) return { success: false as const, error: "No hay CUFD del evento" };
  // La norma pide un CUFD nuevo en el sobre del registro: se renueva antes de registrar
  const ren = await renovarCufd(fila, p.idUsuario);
  const cfg = await obtenerConfiguracionCompleta(pv);
  if (!cfg?.cufd) return { success: false as const, error: ren.mensaje || "Sin CUFD vigente" };
  const descripcion = p.descripcion?.trim() || descripcionEvento(p.codigoEvento);
  const [ev] = await db.insert(siatEventos).values({ codigoEvento: p.codigoEvento, codigoPuntoVenta: pv, descripcion, fechaInicioEvento: p.inicio, fechaFinEvento: p.fin, cufdEvento, cuisEvento: cfg.cuis,
    estadoEvento: "pendiente", intentos: 0, usuarioId: p.idUsuario ?? null }).returning();
  return enviarEvento(ev, pv, cfg, p.idUsuario, p.req);
}

type CfgEv = NonNullable<Awaited<ReturnType<typeof obtenerConfiguracionCompleta>>>;
async function enviarEvento(ev: typeof siatEventos.$inferSelect, pv: number, cfg: CfgEv, idUsuario?: number | null, req?: Request) {
  const descripcion = ev.descripcion, cufdEvento = ev.cufdEvento ?? "", inicio = ev.fechaInicioEvento, fin = ev.fechaFinEvento ?? new Date();
  await db.update(siatEventos).set({ intentos: (ev.intentos ?? 0) + 1 }).where(eq(siatEventos.id, ev.id));
  try {
    const r = await registrarEventoSignificativo({ nit: cfg.nit, cuis: cfg.cuis, cufd: cfg.cufd, codigoSucursal: cfg.codigoSucursal, codigoPuntoVenta: pv,
      cufdEvento, codigoMotivoEvento: ev.codigoEvento, descripcion, inicio: fmt(inicio), fin: fmt(fin) });
    const ok = r?.transaccion === true && !!r?.codigoRecepcionEventoSignificativo;
    await db.update(siatEventos).set({ estadoEvento: ok ? "registrado" : "error", codigoRecepcion: ok ? String(r.codigoRecepcionEventoSignificativo) : null,
      respuestaSiat: JSON.parse(JSON.stringify(r ?? null)), mensajeError: ok ? null : textoMensajes(r), fechaRegistroSiat: ok ? new Date() : null, updatedAt: new Date() }).where(eq(siatEventos.id, ev.id));
    await registrarAuditoria({ idUsuario, modulo: "siat", tabla: "siat_eventos", registroId: ev.id, accion: "REGISTRAR_EVENTO", despues: { codigoEvento: ev.codigoEvento, ok, codigoRecepcion: r?.codigoRecepcionEventoSignificativo }, req });
    return ok ? { success: true as const, id_evento: ev.id, codigo_recepcion: String(r.codigoRecepcionEventoSignificativo) } : { success: false as const, error: textoMensajes(r) || "El SIN rechazó el evento", id_evento: ev.id };
  } catch (e) {
    await db.update(siatEventos).set({ estadoEvento: "error", mensajeError: (e as Error).message, updatedAt: new Date() }).where(eq(siatEventos.id, ev.id));
    return { success: false as const, error: (e as Error).message, id_evento: ev.id };
  }
}

/** Registra ante el SIN una ventana ya cerrada (evento pendiente/error sin código de recepción), con CUFD nuevo en el sobre. */
export async function registrarVentanaCerrada(ev: typeof siatEventos.$inferSelect, pv = 0) {
  const fila = await filaConfig(pv);
  if (!fila) return { success: false as const, error: "Sin configuración SIAT activa para el punto de venta", id_evento: ev.id };
  await renovarCufd(fila);
  const cfg = await obtenerConfiguracionCompleta(pv);
  if (!cfg?.cufd) return { success: false as const, error: "Sin CUFD vigente", id_evento: ev.id };
  return enviarEvento(ev, pv, cfg);
}

/** Todas las ventanas cerradas sin registrar (SIAT caído al cerrarlas, etc.). */
export async function registrarVentanasPendientes() {
  const rows = await db.select().from(siatEventos).where(and(inArray(siatEventos.estadoEvento, ["pendiente", "error"]), isNull(siatEventos.codigoRecepcion),
    isNotNull(siatEventos.fechaFinEvento), isNotNull(siatEventos.cufdEvento),
    // solo ventanas recientes: hay miles de eventos viejos en error (984) que bloqueaban cada envío durante minutos
    gte(siatEventos.fechaInicioEvento, new Date(Date.now() - 72 * 3600_000)))).orderBy(siatEventos.fechaInicioEvento).limit(20);
  // Eventos sin punto de venta guardado: la ventana de la contingencia automática usa el que se congeló al entrar
  const [m] = await q<{ pv: string | null; cufd: string | null }>(sql`SELECT (SELECT valor FROM configuraciones WHERE clave = 'siat_modo_punto_venta') AS pv,
    (SELECT valor FROM configuraciones WHERE clave = 'siat_modo_cufd') AS cufd`);
  const out = [];
  for (const ev of rows) out.push(await registrarVentanaCerrada(ev, ev.codigoPuntoVenta ?? (m?.cufd && ev.cufdEvento === m.cufd ? Number(m.pv ?? 0) : 0)));
  return out;
}

export async function cerrarEvento(id: number, idUsuario?: number | null) {
  const [ev] = await db.update(siatEventos).set({ estadoEvento: "finalizado", fechaFinEvento: new Date(), fechaCierreSiat: new Date(), updatedAt: new Date() }).where(eq(siatEventos.id, id)).returning({ id: siatEventos.id });
  if (!ev) return { success: false, error: "Evento no encontrado" };
  await registrarAuditoria({ idUsuario, modulo: "siat", tabla: "siat_eventos", registroId: id, accion: "CERRAR_EVENTO" });
  return { success: true, id_evento: id };
}
export const listarEventos = (limit = 100) => db.select().from(siatEventos).orderBy(desc(siatEventos.id)).limit(limit);
export const eventosActivos = () => db.select().from(siatEventos).where(inArray(siatEventos.estadoEvento, ["registrado", "pendiente"])).orderBy(desc(siatEventos.id));
