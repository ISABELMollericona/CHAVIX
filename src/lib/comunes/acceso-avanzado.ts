import { secretoSesion } from "@/lib/auth/secreto";
import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from "crypto";
import { eq } from "drizzle-orm";
import { enviarCorreo } from "@/lib/mail/enviar";
import { db } from "@/db";
import { accesoAvanzado } from "@/db/schema";

// Port de App\Services\AccesoAvanzadoService + config/acceso_avanzado.php. Estado en BD (no hay sesión de servidor).
const cfg = {
  correo: process.env.ACCESO_AVANZADO_CORREO ?? "pruebasfacturacion.inno@gmail.com",
  duracionMin: Number(process.env.ACCESO_AVANZADO_DURACION ?? 120),
  codigoMin: Number(process.env.ACCESO_AVANZADO_CODIGO_VIGENCIA ?? 10),
  maxIntentos: 5, maxEnvios: 3, ventanaMin: 15, esperaSeg: 60,
};
const ahora = () => Math.floor(Date.now() / 1000);
export const huella = (ua: string | null) => createHash("sha256").update(ua ?? "").digest("hex").slice(0, 16);
const hash = (codigo: string, sal: string, uid: number) =>
  createHmac("sha256", sal + secretoSesion()).update(`${codigo}|${uid}`).digest("hex");

export function destinoEnmascarado() {
  const [u, d = ""] = cfg.correo.split("@");
  return u ? u.slice(0, 2) + "*".repeat(Math.max(3, u.length - 2)) + "@" + d : "";
}

async function fila(uid: number) {
  const [f] = await db.select().from(accesoAvanzado).where(eq(accesoAvanzado.idUsuario, uid)).limit(1);
  return f ?? null;
}
async function guardar(uid: number, v: Partial<typeof accesoAvanzado.$inferInsert>) {
  await db.insert(accesoAvanzado).values({ idUsuario: uid, ...v }).onConflictDoUpdate({ target: accesoAvanzado.idUsuario, set: v });
}

export async function segundosRestantes(uid: number, ua: string | null) {
  const f = await fila(uid);
  if (!f?.hasta || f.ua !== huella(ua)) return 0;
  return Math.max(0, f.hasta - ahora());
}
export const activo = async (uid: number | null | undefined, ua: string | null) => !!uid && (await segundosRestantes(uid, ua)) > 0;

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

export async function solicitar(uid: number, nombre: string, ip: string): Promise<{ ok: boolean; mensaje: string; espera?: number }> {
  const t = ahora();
  const f = await fila(uid);
  const envios = (f?.envios ?? "").split(",").filter(Boolean).map(Number).filter((x) => x > t - cfg.ventanaMin * 60);
  if (envios.length && t - Math.max(...envios) < cfg.esperaSeg) {
    const falta = cfg.esperaSeg - (t - Math.max(...envios));
    return { ok: false, mensaje: `Espere ${falta} s antes de pedir otro código.`, espera: falta };
  }
  if (envios.length >= cfg.maxEnvios) return { ok: false, mensaje: "Demasiados códigos pedidos. Espere unos minutos e intente de nuevo." };
  const codigo = String(randomInt(0, 1000000)).padStart(6, "0");
  const sal = randomBytes(8).toString("hex");
  await guardar(uid, { hash: hash(codigo, sal, uid), sal, vence: t + cfg.codigoMin * 60, intentos: 0 });
  const html = `<style>@media screen and (max-width:1023.98px){.cx-mail{width:100%!important;max-width:100%!important;box-sizing:border-box!important;word-wrap:break-word}}</style><div class="cx-mail" style="font-family:Arial,sans-serif;max-width:480px"><h3>Código de acceso avanzado</h3>` +
    `<p style="font-size:30px;letter-spacing:6px;font-weight:bold;margin:12px 0">${codigo}</p>` +
    `<p>Válido por ${cfg.codigoMin} minutos y de un solo uso. Habilita los paneles secretos y la configuración avanzada del SIAT por ${cfg.duracionMin / 60} horas.</p>` +
    `<p style="color:#555;font-size:12px">Solicitado por <b>${esc(nombre)}</b> desde la IP ${esc(ip)} el ${new Date().toISOString()}. Si no fue usted, ignore este mensaje.</p></div>`;
  let ok = false;
  try { ok = (await enviarCorreo({ para: cfg.correo, asunto: "Código de acceso avanzado — CHAVIX", html })).ok; } catch { ok = false; }
  if (!ok) {
    await guardar(uid, { hash: null, sal: null, vence: null });
    return { ok: false, mensaje: "No se pudo enviar el correo con el código. Revise la configuración de correo (SMTP_HOST / MAIL_FROM) e intente de nuevo." };
  }
  envios.push(t);
  await guardar(uid, { envios: envios.join(",") });
  return { ok: true, mensaje: `Código enviado a ${destinoEnmascarado()}. Vale ${cfg.codigoMin} minutos.` };
}

export async function verificar(uid: number, codigoIn: string, ua: string | null): Promise<{ ok: boolean; mensaje: string; hasta?: number }> {
  const t = ahora();
  const f = await fila(uid);
  if (!f?.hash || !f.sal) return { ok: false, mensaje: "No hay un código pendiente: pida uno nuevo." };
  if (t > (f.vence ?? 0)) { await guardar(uid, { hash: null, sal: null, vence: null }); return { ok: false, mensaje: "El código venció. Pida uno nuevo." }; }
  const codigo = codigoIn.replace(/\D/g, "");
  const intentos = f.intentos + 1;
  const esperado = Buffer.from(f.hash);
  const dado = Buffer.from(hash(codigo.padStart(6, "0"), f.sal, uid));
  const bien = codigo.length === 6 && esperado.length === dado.length && timingSafeEqual(esperado, dado);
  if (!bien) {
    if (intentos >= cfg.maxIntentos) {
      await guardar(uid, { hash: null, sal: null, vence: null, intentos: 0 });
      return { ok: false, mensaje: "Demasiados intentos fallidos: el código se invalidó. Pida uno nuevo." };
    }
    await guardar(uid, { intentos });
    return { ok: false, mensaje: `Código incorrecto. Quedan ${cfg.maxIntentos - intentos} intento(s).` };
  }
  const hasta = t + cfg.duracionMin * 60;
  await guardar(uid, { hash: null, sal: null, vence: null, intentos: 0, hasta, ua: huella(ua) });
  return { ok: true, mensaje: `Acceso avanzado habilitado por ${cfg.duracionMin / 60} horas.`, hasta };
}

export async function cerrar(uid: number) {
  await guardar(uid, { hash: null, sal: null, vence: null, hasta: null, ua: null });
}
