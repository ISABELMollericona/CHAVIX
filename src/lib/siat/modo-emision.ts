/**
 * Estado EN LÍNEA / FUERA DE LÍNEA (port de ModoEmisionService). Se guarda en `configuraciones`
 * (mismas claves que el original) para compartirlo entre instancias serverless.
 * Al entrar en contingencia se congela el CUFD vigente; al salir se cierra la ventana real como siat_evento 'pendiente'.
 */
import { and, eq, gte, isNotNull } from "drizzle-orm";
import { db } from "@/db";
import { siatEventos } from "@/db/schema";
import { q, sql } from "./db";
import { ambienteActivo } from "./config";
import { verificarComunicacion } from "./operaciones-soap";
import { registrarAuditoria } from "@/lib/audit";
import { descripcionEvento } from "./eventos";

export const FALLOS_PARA_ENTRAR = 3;
export const MINUTOS_ENTRE_CHEQUEOS = 15;
export const MAX_HORAS_FUERA_DE_LINEA = 2;
export const MOTIVO_CORTE_INTERNET = 1;
export const MOTIVO_SERVICIO_CAIDO = 2;
export const TIMEOUT_VERIFICACION_MS = 10_000;

const K = { modo: "siat_modo_emision", desde: "siat_modo_desde", motivo: "siat_modo_motivo", desc: "siat_modo_descripcion", cufd: "siat_modo_cufd", control: "siat_modo_cufd_control",
  cuis: "siat_modo_cuis", pv: "siat_modo_punto_venta", simulado: "siat_modo_simulado", fallos: "siat_modo_fallos", chequeo: "siat_modo_proximo_chequeo" } as const;

export async function obtener(clave: string, def = ""): Promise<string> {
  const [r] = await q<{ valor: string | null }>(sql`SELECT valor FROM configuraciones WHERE clave = ${clave} LIMIT 1`);
  return r?.valor ?? def;
}
export async function establecer(clave: string, valor: string) {
  const u = await q(sql`UPDATE configuraciones SET valor = ${valor}, updated_at = now() WHERE clave = ${clave} RETURNING id`);
  if (!u.length) await q(sql`INSERT INTO configuraciones (clave, valor, tipo, grupo, created_at, updated_at) VALUES (${clave}, ${valor}, 'string', 'siat', now(), now())`);
}

const minutosDesde = (iso: string) => (iso ? Math.floor((Date.now() - new Date(iso).getTime()) / 60_000) : 0);

export const estaFueraDeLinea = async () => (await obtener(K.modo, "EN_LINEA")) === "FUERA_DE_LINEA";
export async function excedeTopeNormativo() {
  const d = await obtener(K.desde);
  return !!d && minutosDesde(d) >= MAX_HORAS_FUERA_DE_LINEA * 60;
}
export async function debeReintentarConexion() {
  if (!(await estaFueraDeLinea())) return false;
  if (await excedeTopeNormativo()) return true;
  const p = await obtener(K.chequeo);
  return !p || new Date(p).getTime() <= Date.now();
}
export async function estado() {
  const fuera = await estaFueraDeLinea();
  const desde = await obtener(K.desde);
  return { modo: fuera ? "FUERA_DE_LINEA" : "EN_LINEA", fuera_de_linea: fuera, desde: fuera ? desde : null, minutos: fuera && desde ? minutosDesde(desde) : 0,
    motivo: fuera ? Number(await obtener(K.motivo, "1")) : null, descripcion: fuera ? await obtener(K.desc) : null, punto_venta: fuera ? Number(await obtener(K.pv, "0")) : null,
    proximo_chequeo: fuera ? await obtener(K.chequeo) : null, excede_2_horas: fuera && (await excedeTopeNormativo()), fallos_seguidos: Number(await obtener(K.fallos, "0")) };
}
/** CUFD congelado al entrar en contingencia: el que llevan todas las facturas de la ventana y el que viaja como cufdEvento. */
export async function cufdCongelado() {
  // una sola consulta para las 6 claves (antes eran 6 viajes a la base por cada factura emitida fuera de línea)
  const filas = await q<{ clave: string; valor: string | null }>(sql`SELECT clave, valor FROM configuraciones WHERE clave IN (${K.modo}, ${K.cufd}, ${K.control}, ${K.cuis}, ${K.pv})`);
  const v = (c: string, d = "") => filas.find((r) => r.clave === c)?.valor ?? d;
  if (v(K.modo, "EN_LINEA") !== "FUERA_DE_LINEA") return null;
  const cufd = v(K.cufd).trim();
  if (!cufd) return null;
  return { cufd, codigoControlCufd: v(K.control).trim(), cuis: v(K.cuis).trim(), codigoPuntoVenta: Number(v(K.pv, "0")) };
}

export function motivoSegunError(mensaje: string): number {
  const t = mensaje.toLowerCase();
  return ["http", "500", "503", "internal server", "null point", "fault"].some((p) => t.includes(p)) ? MOTIVO_SERVICIO_CAIDO : MOTIVO_CORTE_INTERNET;
}

/** Modo Inspección (Configuraciones → Simulador de Eventos Significativos): SIAT se trata como inaccesible. */
export const DETALLE_INSPECCION = "Modo Inspección SIAT";
export const simulandoDesconexion = async () => (await obtener("siat_simular_desconexion", "0")) === "1";
export const entradaSimulada = async () => (await obtener(K.simulado, "0")) === "1";

type CfgCongelar = { cufd: string; codigoControlCufd?: string; cuis?: string; codigoPuntoVenta?: number };

export async function entrarFueraDeLinea(cfg: CfgCongelar, motivo = MOTIVO_CORTE_INTERNET, detalle = "") {
  if (await estaFueraDeLinea()) return;
  const cufd = (cfg.cufd ?? "").trim();
  if (!cufd) return; // sin CUFD que congelar no se puede entrar
  const ahora = new Date();
  await establecer(K.modo, "FUERA_DE_LINEA");
  await establecer(K.desde, ahora.toISOString());
  await establecer(K.motivo, String(motivo));
  await establecer(K.desc, descripcionEvento(motivo));
  await establecer(K.cufd, cufd);
  await establecer(K.control, (cfg.codigoControlCufd ?? "").trim());
  await establecer(K.cuis, (cfg.cuis ?? "").trim());
  await establecer(K.pv, String(cfg.codigoPuntoVenta ?? 0));
  await establecer(K.chequeo, new Date(ahora.getTime() + MINUTOS_ENTRE_CHEQUEOS * 60_000).toISOString());
  await establecer(K.fallos, "0");
  await establecer(K.simulado, detalle === DETALLE_INSPECCION ? "1" : "0");
  await registrarAuditoria({ modulo: "siat", tabla: "configuraciones", accion: "ENTRAR_FUERA_DE_LINEA", despues: { motivo, detalle, punto_venta: cfg.codigoPuntoVenta ?? 0 } });
}

/** Acumula fallos de comunicación; al llegar al umbral entra a contingencia. true si esta llamada la disparó. */
export async function registrarFalloComunicacion(cfg: CfgCongelar, motivo?: number, detalle = ""): Promise<boolean> {
  if (await estaFueraDeLinea()) return false;
  const fallos = Number(await obtener(K.fallos, "0")) + 1;
  await establecer(K.fallos, String(fallos));
  if (fallos < FALLOS_PARA_ENTRAR) return false;
  await entrarFueraDeLinea(cfg, motivo ?? motivoSegunError(detalle), detalle);
  return estaFueraDeLinea();
}
export async function registrarExitoComunicacion() {
  if (Number(await obtener(K.fallos, "0")) !== 0) await establecer(K.fallos, "0");
}

/** Cierra la contingencia y deja la ventana real como evento 'pendiente' de registrar en el SIN. */
export async function volverEnLinea() {
  if (!(await estaFueraDeLinea())) return null;
  const desde = await obtener(K.desde), motivo = Number(await obtener(K.motivo, "1")), cufd = (await obtener(K.cufd)).trim(), cuis = (await obtener(K.cuis)).trim();
  let evento = null;
  // Si el evento de esta misma ventana ya se registró en el SIN (paso 3 del simulador), no se crea otro que lo duplique.
  const [yaRegistrado] = desde && cufd ? await db.select().from(siatEventos).where(and(eq(siatEventos.cufdEvento, cufd), isNotNull(siatEventos.codigoRecepcion), gte(siatEventos.fechaFinEvento, new Date(desde)))).limit(1) : [];
  if (yaRegistrado) evento = yaRegistrado;
  else if (desde && cufd) {
    [evento] = await db.insert(siatEventos).values({ codigoEvento: motivo, descripcion: (await obtener(K.desc)) || descripcionEvento(motivo), fechaInicioEvento: new Date(desde),
      fechaFinEvento: new Date(), cufdEvento: cufd, cuisEvento: cuis, estadoEvento: "pendiente" }).returning();
  }
  await establecer(K.modo, "EN_LINEA");
  await establecer(K.fallos, "0");
  await establecer(K.chequeo, "");
  await registrarAuditoria({ modulo: "siat", tabla: "siat_eventos", registroId: evento?.id, accion: "VOLVER_EN_LINEA", despues: { motivo, desde } });
  return evento;
}

/** verificarComunicacion del recurso de facturación con timeout corto. Modo Inspección responde como inaccesible. */
export async function comunicacionOk(): Promise<boolean> {
  if (await simulandoDesconexion()) return false;
  try {
    const r = await verificarComunicacion("compra_venta");
    return !!r.ok;
  } catch { return false; }
}

/** Reintenta la conexión si toca. true si se volvió a EN LÍNEA. */
export async function intentarVolverEnLinea(forzar = false): Promise<boolean> {
  if (!forzar && !(await debeReintentarConexion())) return false;
  if (!(await estaFueraDeLinea())) return false;
  await establecer(K.chequeo, new Date(Date.now() + MINUTOS_ENTRE_CHEQUEOS * 60_000).toISOString());
  if (!(await comunicacionOk())) return false;
  await volverEnLinea();
  return true;
}
void ambienteActivo;
