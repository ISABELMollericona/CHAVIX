import { secretoSesion } from "@/lib/auth/secreto";
import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from "crypto";
import { NextResponse } from "next/server";
import { and, eq, gt, sql } from "drizzle-orm";
import { enviarCorreo } from "@/lib/mail/enviar";
import { db } from "@/db";
import { movilTokens, movilLimites, dispositivosMoviles, codigosVerificacion } from "@/db/schema";
import { filas } from "@/lib/reportes/q";
import { getPermisosDeUsuario } from "./permisos";
import { licenciaActiva, licenciaMovil } from "@/lib/licencia";

export const DIAS_TOKEN = 30;
export const json = (d: unknown, status = 200) => NextResponse.json(d, { status });
export const msg = (message: string, status: number, extra: Record<string, unknown> = {}) => json({ ok: false, message, ...extra }, status);
export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
export const ipDe = (req: Request) => req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
const cfgNum = (k: string, d: number) => Number(process.env[k] ?? d) || d;

// ───────────── Límites (RateLimiter de Laravel) ─────────────
export async function limiteExcedido(clave: string, max: number): Promise<number> {
  const [r] = await db.select().from(movilLimites).where(and(eq(movilLimites.clave, clave), gt(movilLimites.expira, new Date())));
  return r && r.n >= max ? Math.max(1, Math.ceil((r.expira.getTime() - Date.now()) / 1000)) : 0;
}
export async function limiteGolpe(clave: string, segundos: number) {
  await db.execute(sql`INSERT INTO movil_limites (clave, n, expira) VALUES (${clave}, 1, now() + (${segundos} * interval '1 second'))
    ON CONFLICT (clave) DO UPDATE SET n = CASE WHEN movil_limites.expira > now() THEN movil_limites.n + 1 ELSE 1 END,
    expira = CASE WHEN movil_limites.expira > now() THEN movil_limites.expira ELSE now() + (${segundos} * interval '1 second') END`);
}
// Sin DELETE: el contador se inactiva (vencido = no cuenta).
export const limiteLimpiar = (clave: string) => db.update(movilLimites).set({ n: 0, expira: new Date(0) }).where(eq(movilLimites.clave, clave));
/** Equivale a `limitar()`: devuelve respuesta 429 si se pasó del máximo; si no, cuenta el golpe. */
export async function limitar(req: Request, nombre: string, max: number, extra = "") {
  const k = `movil-${nombre}:${ipDe(req)}${extra}`;
  if (await limiteExcedido(k, max)) return msg("Demasiadas solicitudes. Espere unos minutos.", 429);
  await limiteGolpe(k, 600);
  return null;
}
/** Bandera con vencimiento (desbloqueos). */
export async function banderaSet(clave: string, segundos: number) {
  await db.execute(sql`INSERT INTO movil_limites (clave, n, expira) VALUES (${clave}, 1, now() + (${segundos} * interval '1 second'))
    ON CONFLICT (clave) DO UPDATE SET n = 1, expira = now() + (${segundos} * interval '1 second')`);
}
export async function banderaSegundos(clave: string): Promise<number> {
  const [r] = await db.select().from(movilLimites).where(eq(movilLimites.clave, clave));
  return r ? Math.max(0, Math.ceil((r.expira.getTime() - Date.now()) / 1000)) : 0;
}

// ───────────── Tokens ─────────────
export async function emitirToken(idUsuario: number) {
  const token = randomBytes(48).toString("base64url").slice(0, 64);
  await db.insert(movilTokens).values({ hash: sha256(token), idUsuario, expira: new Date(Date.now() + DIAS_TOKEN * 864e5) });
  return token;
}
// Sin DELETE: el token queda vencido (despachar() exige expira > ahora).
export const revocarToken = (token: string) => db.update(movilTokens).set({ expira: new Date(0) }).where(eq(movilTokens.hash, sha256(token)));
export const bearer = (req: Request) => (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();

// ───────────── Licencia por dispositivo ─────────────
const obligatoria = () => process.env.LICENCIA_MOVIL === "true" || process.env.LICENCIA_MOVIL === "1";
export const huella = (id: string) => sha256(`MOVIL|${id.trim()}|${process.env.LICENCIA_HMAC_SECRET ?? "chavix-default-salt"}`);
export const codigoDispositivo = (id: string) => (huella(id).slice(0, 12).toUpperCase().match(/.{4}/g) ?? []).join("-");
export const idValido = (id?: string | null) => !!id && /^[A-Za-z0-9_-]{16,80}$/.test(id);
export const registroDispositivo = async (id: string) => (await db.select().from(dispositivosMoviles).where(eq(dispositivosMoviles.huella, huella(id))))[0] ?? null;

type Veredicto = { ok: boolean; code: string; message: string };
export async function dispositivoAutorizado(id: string | null, usuario?: string): Promise<Veredicto> {
  if (licenciaActiva()) { // licencia por equipo (servidor de licencias); independiente de LICENCIA_MOVIL
    if (!idValido(id)) return { ok: false, code: "LICENCIA_INVALIDA", message: "La app no envió la identificación del dispositivo. Actualice la app." };
    const l = await licenciaMovil(id!, !!usuario);
    if (!l.ok) return { ok: false, code: "LICENCIA_INVALIDA", message: l.message };
  }
  if (!obligatoria()) return { ok: true, code: "OK", message: "Licencia por dispositivo desactivada." };
  if (!idValido(id)) return { ok: false, code: "DISPOSITIVO_NO_ACTIVADO", message: "La app no envió la identificación del dispositivo. Actualice la app." };
  const r = await registroDispositivo(id!);
  if (!r || r.estado === "INACTIVO") return { ok: false, code: "DISPOSITIVO_NO_ACTIVADO", message: "Este dispositivo no está activado. Pida el código de activación al administrador." };
  if (r.estado === "PENDIENTE") return { ok: false, code: "DISPOSITIVO_NO_ACTIVADO", message: "Este dispositivo está pendiente de activación. Pida el código al administrador." };
  if (r.estado !== "ACTIVO") return { ok: false, code: "DISPOSITIVO_BLOQUEADO", message: "Este dispositivo fue bloqueado. Contacte al administrador." };
  if (!r.licenciaOk) return { ok: false, code: "LICENCIA_INVALIDA", message: r.licenciaMsg || "Licencia inválida" };
  // "tocar": último acceso/usuario, como máximo una vez por minuto
  if (!r.ultimoAcceso || Date.now() - r.ultimoAcceso.getTime() > 60_000) {
    await db.update(dispositivosMoviles).set({ ultimoAcceso: new Date(), ...(usuario ? { ultimoUsuario: usuario.slice(0, 120) } : {}) }).where(eq(dispositivosMoviles.id, r.id));
  }
  return { ok: true, code: "OK", message: "Dispositivo autorizado" };
}

type Info = { nombre: string; plataforma: string; user_agent: string };
async function completarActivacion(h: string, codigo: string, info: Info, ip: string) {
  const max = cfgNum("LICENCIA_MOVIL_MAX", 5);
  const [{ n }] = await filas(sql`SELECT COUNT(*)::int AS n FROM dispositivos_moviles WHERE estado='ACTIVO' AND huella <> ${h}`);
  if (max > 0 && n >= max) return { ok: false, mensaje: `Se alcanzó el máximo de ${max} dispositivos activos en este servidor. Un administrador debe bloquear o inactivar alguno.` };
  const ahora = new Date();
  const datos = { codigo, nombre: info.nombre.slice(0, 120), plataforma: info.plataforma.slice(0, 80), userAgent: info.user_agent.slice(0, 255), ip: ip.slice(0, 45),
    estado: "ACTIVO", licenciaOk: true, licenciaMsg: null, activadoEn: ahora, ultimoAcceso: ahora, updatedAt: ahora };
  await db.insert(dispositivosMoviles).values({ huella: h, ...datos }).onConflictDoUpdate({ target: dispositivosMoviles.huella, set: datos });
  return { ok: true, mensaje: "Dispositivo activado." };
}
export async function solicitarActivacion(id: string, info: Info, ip: string) {
  if (!idValido(id)) return { ok: false, mensaje: "Identificación de dispositivo inválida." };
  const r = await registroDispositivo(id);
  if (r?.estado === "ACTIVO") return { ok: false, mensaje: "Este dispositivo ya está activado." };
  if (r?.estado === "BLOQUEADO") return { ok: false, mensaje: "Este dispositivo fue bloqueado por el administrador." };
  const pendiente = { codigo: codigoDispositivo(id), nombre: info.nombre.slice(0, 120), plataforma: info.plataforma.slice(0, 80), userAgent: info.user_agent.slice(0, 255), ip: ip.slice(0, 45), estado: "PENDIENTE" };
  if (!r) await db.insert(dispositivosMoviles).values({ huella: huella(id), ...pendiente });
  else if (r.estado === "INACTIVO") await db.update(dispositivosMoviles).set({ ...pendiente, updatedAt: new Date() }).where(eq(dispositivosMoviles.id, r.id));
  const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
  const detalle = `<table style="font-size:14px;margin:10px 0"><tr><td><b>Dispositivo</b></td><td>${esc(info.nombre || "sin nombre")}</td></tr><tr><td><b>Plataforma</b></td><td>${esc(info.plataforma)}</td></tr><tr><td><b>Código</b></td><td>${esc(codigoDispositivo(id))}</td></tr></table><p>Escriba este código en el dispositivo para activar la app móvil de CHAVIX.</p>`;
  return enviarCodigo("dispositivo", huella(id), "Código para activar un dispositivo móvil", detalle, ip);
}
export async function activarDispositivo(id: string, codigo: string, info: Info, ip: string) {
  if (!idValido(id)) return { ok: false, mensaje: "Identificación de dispositivo inválida." };
  const r = await registroDispositivo(id);
  if (r?.estado === "BLOQUEADO") return { ok: false, mensaje: "Este dispositivo fue bloqueado por el administrador." };
  if (r?.estado === "ACTIVO") return { ok: true, mensaje: "El dispositivo ya estaba activado." };
  const v = await verificarCodigo("dispositivo", huella(id), codigo);
  if (!v.ok) return v;
  return completarActivacion(huella(id), codigoDispositivo(id), info, ip);
}
export async function aprobarDispositivo(id: number) {
  const [d] = await db.select().from(dispositivosMoviles).where(eq(dispositivosMoviles.id, id));
  if (!d || d.estado === "INACTIVO") return { ok: false, mensaje: "Dispositivo no encontrado." };
  if (d.estado === "ACTIVO") return { ok: true, mensaje: "El dispositivo ya estaba activado." };
  return completarActivacion(d.huella, d.codigo ?? "", { nombre: d.nombre ?? "", plataforma: d.plataforma ?? "", user_agent: d.userAgent ?? "" }, d.ip ?? "");
}
export async function estadoDispositivo(id: string) {
  const r = await registroDispositivo(id);
  const v = await dispositivoAutorizado(id);
  return {
    obligatoria: obligatoria(), codigo: codigoDispositivo(id), activado: r?.estado === "ACTIVO", autorizado: v.ok, code: v.code, mensaje: v.message,
    estado: !r || r.estado === "INACTIVO" ? "SIN ACTIVAR" : r.estado, activado_en: r?.activadoEn ?? null, ultima_validacion: r?.ultimaValidacion ?? null, destino_codigo: destinoEnmascarado(),
  };
}

// ───────────── Código de 6 dígitos por correo (CodigoCorreo) ─────────────
const destino = () => (process.env.MOVIL_CODIGO_CORREO || process.env.ACCESO_AVANZADO_CORREO || "").trim();
export function destinoEnmascarado(d = destino()) {
  const [u, dom] = d.split("@");
  return !u ? "" : u.slice(0, 2) + "*".repeat(Math.max(3, u.length - 2)) + "@" + (dom ?? "");
}
const hashCodigo = (codigo: string, sal: string, prop: string, clave: string) =>
  createHmac("sha256", sal + secretoSesion()).update(`${codigo}|${prop}|${clave}`).digest("hex");

export async function enviarCodigo(prop: string, clave: string, titulo: string, detalleHtml: string, ip = ""): Promise<{ ok: boolean; mensaje: string; espera?: number }> {
  const dest = destino();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(dest)) return { ok: false, mensaje: "No hay un correo válido configurado para recibir los códigos." };
  const ahora = Date.now();
  const ventana = cfgNum("MOVIL_CODIGO_VENTANA_MIN", 15) * 60_000, esperaS = cfgNum("MOVIL_CODIGO_ESPERA_S", 60), vigMin = cfgNum("MOVIL_CODIGO_VIGENCIA", 10);
  const [prev] = await db.select().from(codigosVerificacion).where(and(eq(codigosVerificacion.proposito, prop), eq(codigosVerificacion.clave, clave)));
  const envios = ((prev?.envios as number[] | null) ?? []).filter((t) => t > ahora - ventana);
  if (envios.length && ahora - Math.max(...envios) < esperaS * 1000) {
    const falta = Math.ceil(esperaS - (ahora - Math.max(...envios)) / 1000);
    return { ok: false, mensaje: `Espere ${falta} s antes de pedir otro código.`, espera: falta };
  }
  if (envios.length >= 3) return { ok: false, mensaje: "Demasiados códigos pedidos. Espere unos minutos e intente de nuevo." };
  const codigo = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const sal = randomBytes(8).toString("hex");
  const html = `<div style="font-family:Arial,sans-serif;max-width:480px"><h3>${titulo}</h3><p style="font-size:32px;letter-spacing:7px;font-weight:bold;margin:12px 0">${codigo}</p><p>Válido por ${vigMin} minutos y de un solo uso.</p>${detalleHtml}<p style="color:#555;font-size:12px">Solicitado desde la IP ${ip || "desconocida"} el ${new Date().toISOString()}. Si no fue usted, ignore este mensaje: sin el código no se activa ni cambia nada.</p></div>`;
  try {
    await correo(dest, `${titulo} — CHAVIX`, html);
  } catch (e) {
    console.error("movil CodigoCorreo: fallo al enviar", String((e as Error).message).slice(0, 200));
    return { ok: false, mensaje: "No se pudo enviar el correo con el código. Revise la configuración de correo (SMTP) del servidor." };
  }
  const valores = { sal, hash: hashCodigo(codigo, sal, prop, clave), vence: new Date(ahora + vigMin * 60_000), intentos: 0, envios: [...envios, ahora] };
  await db.insert(codigosVerificacion).values({ proposito: prop, clave, ...valores }).onConflictDoUpdate({ target: [codigosVerificacion.proposito, codigosVerificacion.clave], set: valores });
  return { ok: true, mensaje: `Código enviado a ${destinoEnmascarado(dest)}. Vale ${vigMin} minutos.` };
}

export async function verificarCodigo(prop: string, clave: string, codigoIn: string): Promise<{ ok: boolean; mensaje: string }> {
  const [p] = await db.select().from(codigosVerificacion).where(and(eq(codigosVerificacion.proposito, prop), eq(codigosVerificacion.clave, clave)));
  // Sin DELETE: el código queda inactivo (hash vacío = no hay código pendiente).
  const borrar = () => db.update(codigosVerificacion).set({ hash: "", vence: new Date(0), intentos: 0, envios: [] }).where(and(eq(codigosVerificacion.proposito, prop), eq(codigosVerificacion.clave, clave)));
  if (!p || !p.hash) return { ok: false, mensaje: "No hay un código pendiente: pida uno nuevo." };
  if (Date.now() > p.vence.getTime()) { await borrar(); return { ok: false, mensaje: "El código venció. Pida uno nuevo." }; }
  const codigo = codigoIn.replace(/\D/g, "");
  const intentos = p.intentos + 1;
  const esperado = Buffer.from(p.hash), real = Buffer.from(hashCodigo(codigo, p.sal, prop, clave));
  const bien = codigo.length === 6 && esperado.length === real.length && timingSafeEqual(esperado, real);
  if (!bien) {
    if (intentos >= 5) { await borrar(); return { ok: false, mensaje: "Demasiados intentos fallidos: el código se invalidó. Pida uno nuevo." }; }
    await db.update(codigosVerificacion).set({ intentos }).where(eq(codigosVerificacion.id, p.id));
    return { ok: false, mensaje: `Código incorrecto. Quedan ${5 - intentos} intento(s).` };
  }
  await borrar();
  return { ok: true, mensaje: "Código correcto." };
}

async function correo(to: string, subject: string, html: string) {
  const r = await enviarCorreo({ para: to, asunto: subject, html });
  if (!r.ok) throw new Error(r.error ?? "No se pudo enviar el correo");
}

export { getPermisosDeUsuario };
