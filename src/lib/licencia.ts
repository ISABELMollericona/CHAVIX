import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import type { NextRequest, NextResponse } from "next/server";
import { opcionesCookie } from "@/lib/auth/session";

// Licencia por equipo. Solo se activa con LICENCIA_URL y LICENCIA_SHARED_SECRET; sin ellas no cambia nada.
export const COOKIE_EQUIPO = "chavix_equipo";
export const COOKIE_LICENCIA = "chavix_licencia";

const REVALIDAR = 5 * 60_000; // se vuelve a preguntar al servidor
const GRACIA = 5 * 86_400_000; // si el servidor no responde
const DURACION = 400 * 86_400; // máximo que aceptan los navegadores

export const licenciaActiva = () => !!process.env.LICENCIA_URL && !!process.env.LICENCIA_SHARED_SECRET;

const idValido = (id?: string | null): id is string => !!id && /^[A-Za-z0-9_-]{16,80}$/.test(id);

/** Identidad del equipo: cabecera x-device-id (.exe/.apk) o, si no hay, la cookie. */
export function equipoDe(req: NextRequest): string | null {
  const cabecera = req.headers.get("x-device-id");
  if (idValido(cabecera)) return cabecera;
  const cookie = req.cookies.get(COOKIE_EQUIPO)?.value;
  return idValido(cookie) ? cookie : null;
}
export const nuevoEquipo = () => randomUUID();
export const guardarEquipo = (res: NextResponse, id: string) => res.cookies.set(COOKIE_EQUIPO, id, opcionesCookie(DURACION));

// ───── Cookie firmada con la última respuesta buena del servidor ─────
// t = última validación correcta; r = último intento (para no preguntar en cada petición si no responde).
type Sello = { id: string; t: number; r: number; vence: string | null };

const firmar = (texto: string) => createHmac("sha256", process.env.LICENCIA_SHARED_SECRET!).update(`sello.${texto}`).digest("base64url");

function leerSello(token: string | undefined, id: string): Sello | null {
  const [datos, firma] = (token ?? "").split(".");
  if (!datos || !firma) return null;
  const esperada = Buffer.from(firmar(datos));
  const recibida = Buffer.from(firma);
  if (esperada.length !== recibida.length || !timingSafeEqual(esperada, recibida)) return null;
  const s = JSON.parse(Buffer.from(datos, "base64url").toString()) as Sello;
  return s.id === id ? s : null;
}
function ponerSello(res: NextResponse, s: Sello) {
  const datos = Buffer.from(JSON.stringify(s)).toString("base64url");
  res.cookies.set(COOKIE_LICENCIA, `${datos}.${firmar(datos)}`, opcionesCookie(DURACION));
}
export const sellar = (res: NextResponse, id: string, vence: string | null) => ponerSello(res, { id, t: Date.now(), r: Date.now(), vence });

/** La fecha de vencimiento se interpreta en hora de Bolivia, igual que en el servidor de licencias. */
const vencida = (vence: string | null) => !!vence && vence < new Date(Date.now() - 4 * 3_600_000).toISOString().slice(0, 10);

// ───── Servidor de licencias ─────
export type RespuestaLicencia = { valid: boolean; estado: string; message: string; vence_en: string | null };
/** respondio = false: no hubo una respuesta utilizable (caído, sin red, error o secreto incorrecto). */
export type Consulta = RespuestaLicencia & { respondio: boolean };

export async function consultarLicencia(
  accion: "solicitar" | "estado",
  equipo_id: string,
  extra: { cliente?: string; nombre?: string; tipo?: string; so?: string } = {},
): Promise<Consulta> {
  const sinRespuesta = { respondio: false, valid: false, estado: "sin_respuesta", vence_en: null };
  const body = JSON.stringify({ accion, equipo_id, ...extra, ts: Date.now() });
  try {
    const r = await fetch(`${process.env.LICENCIA_URL!.replace(/\/+$/, "")}/api/licencia`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-signature": createHmac("sha256", process.env.LICENCIA_SHARED_SECRET!).update(body).digest("hex"),
      },
      body,
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    const j = (await r.json()) as Partial<RespuestaLicencia>;
    if (!r.ok || typeof j.valid !== "boolean") return { ...sinRespuesta, message: j.message || "El servidor de licencias devolvió un error." };
    return { respondio: true, valid: j.valid, estado: j.estado ?? "", message: j.message ?? "", vence_en: j.vence_en ?? null };
  } catch {
    return { ...sinRespuesta, message: "No se pudo conectar con el servidor de licencias." };
  }
}

// ───── Control usado por src/proxy.ts ─────
export async function controlarLicencia(req: NextRequest): Promise<{ permitido: boolean; aplicar: (res: NextResponse) => void }> {
  const id = equipoDe(req);
  if (!id) return { permitido: false, aplicar: () => {} };

  // Un WebView suele mandar x-device-id solo en la primera carga: se recuerda en la cookie.
  const recordar = (res: NextResponse) => {
    if (req.cookies.get(COOKIE_EQUIPO)?.value !== id) guardarEquipo(res, id);
  };

  const sello = leerSello(req.cookies.get(COOKIE_LICENCIA)?.value, id);
  const ahora = Date.now();
  const enGracia = !!sello && ahora - sello.t < GRACIA && !vencida(sello.vence);
  if (sello && enGracia && ahora - sello.r < REVALIDAR) return { permitido: true, aplicar: recordar };

  const c = await consultarLicencia("estado", id);
  if (c.respondio) {
    return {
      permitido: c.valid,
      aplicar: (res) => {
        recordar(res);
        if (!c.valid) return void res.cookies.delete(COOKIE_LICENCIA);
        sellar(res, id, c.vence_en);
        guardarEquipo(res, id); // renueva la identidad del equipo
      },
    };
  }
  return {
    permitido: enGracia,
    aplicar: (res) => {
      recordar(res);
      if (sello && enGracia) ponerSello(res, { ...sello, r: ahora });
    },
  };
}

// ───── App móvil (/m y /api/movil): se valida el x-device-id contra el mismo servidor ─────
// Se recuerda en memoria de la instancia la última respuesta buena (no hay cookie en esta API).
const bien = new Map<string, { t: number; r: number; vence: string | null }>();

/** solicitar = true solo cuando ya se verificó usuario y contraseña, para que nadie llene el panel sin credenciales. */
export async function licenciaMovil(id: string, solicitar = false): Promise<{ ok: boolean; message: string }> {
  if (!licenciaActiva()) return { ok: true, message: "" };
  const codigo = ` Código del equipo: ${id.slice(0, 8).toUpperCase()}`;
  const ahora = Date.now();
  const previo = bien.get(id);
  if (previo && ahora - previo.r < REVALIDAR && !vencida(previo.vence)) return { ok: true, message: "" };

  let c = await consultarLicencia("estado", id);
  if (c.respondio && c.estado === "sin_solicitud" && solicitar) {
    const cliente = process.env.LICENCIA_CLIENTE || process.env.NOMBRE_COMERCIAL_NEGOCIO || "CHAVIX (sin nombre de cliente)";
    c = await consultarLicencia("solicitar", id, { cliente, nombre: `Móvil ${id.slice(0, 8).toUpperCase()}`, tipo: "celular", so: "App móvil" });
  }
  if (c.respondio) {
    if (c.valid) bien.set(id, { t: ahora, r: ahora, vence: c.vence_en });
    else bien.delete(id);
    return c.valid ? { ok: true, message: "" } : { ok: false, message: c.message + codigo };
  }
  if (previo && ahora - previo.t < GRACIA && !vencida(previo.vence)) {
    bien.set(id, { ...previo, r: ahora });
    return { ok: true, message: "" };
  }
  return { ok: false, message: c.message + codigo };
}
