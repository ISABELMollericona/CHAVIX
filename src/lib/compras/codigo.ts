import { secretoSesion } from "@/lib/auth/secreto";
import { createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { codigosVerificacion } from "@/db/schema";
import { enviarCorreo, smtpConfigurado } from "@/lib/mail/enviar";

const h = (cod: string, sal: string, p: string, k: string) => createHmac("sha256", sal + secretoSesion()).update(`${cod}|${p}|${k}`).digest("hex");
const VIGENCIA = 10, ESPERA = 60, MAX_ENVIOS = 3, MAX_INTENTOS = 5, VENTANA = 15 * 60000;

async function correo(a: string, asunto: string, html: string) {
  return (await enviarCorreo({ para: a, asunto, html })).ok;
}

export async function enviarCodigo(proposito: string, clave: string, titulo: string, detalle: string, ip: string) {
  const destino = (process.env.MAIL_CODIGO_DESTINO || process.env.MAIL_FROM || process.env.SMTP_USER || "").trim();
  if (!smtpConfigurado()) return { ok: false, mensaje: "No se pudo enviar el correo con el código. Revise la configuración de correo (SMTP) del servidor." };
  if (!/^[^@\s<]+@[^@\s>]+$/.test(destino) && !/<[^@\s]+@[^@\s]+>/.test(destino)) return { ok: false, mensaje: "No hay un correo válido configurado para recibir los códigos." };
  const ahora = Date.now();
  const [ex] = await db.select().from(codigosVerificacion).where(and(eq(codigosVerificacion.proposito, proposito), eq(codigosVerificacion.clave, clave)));
  const envios = ((ex?.envios as number[] | null) ?? []).filter((t) => t > ahora - VENTANA);
  if (envios.length && ahora - Math.max(...envios) < ESPERA * 1000) { const f = Math.ceil(ESPERA - (ahora - Math.max(...envios)) / 1000); return { ok: false, mensaje: `Espere ${f} s antes de pedir otro código.`, espera: f }; }
  if (envios.length >= MAX_ENVIOS) return { ok: false, mensaje: "Demasiados códigos pedidos. Espere unos minutos e intente de nuevo." };
  const codigo = String(randomInt(0, 1000000)).padStart(6, "0"), sal = randomBytes(8).toString("hex");
  const html = `<style>@media screen and (max-width:1023.98px){.cx-mail{width:100%!important;max-width:100%!important;box-sizing:border-box!important;word-wrap:break-word}}</style><div class="cx-mail" style="font-family:Arial,sans-serif;max-width:480px"><h3>${titulo}</h3><p style="font-size:32px;letter-spacing:7px;font-weight:bold">${codigo}</p><p>Válido por ${VIGENCIA} minutos y de un solo uso.</p>${detalle}<p style="color:#555;font-size:12px">Solicitado desde la IP ${ip || "desconocida"}. Si no fue usted, ignore este mensaje.</p></div>`;
  if (!(await correo(destino, `${titulo} — CHAVIX`, html))) return { ok: false, mensaje: "No se pudo enviar el correo con el código. Revise la configuración de correo del servidor." };
  const v = { sal, hash: h(codigo, sal, proposito, clave), vence: new Date(ahora + VIGENCIA * 60000), intentos: 0, envios: [...envios, ahora] };
  if (ex) await db.update(codigosVerificacion).set(v).where(eq(codigosVerificacion.id, ex.id));
  else await db.insert(codigosVerificacion).values({ proposito, clave, ...v });
  const [u, d] = destino.replace(/.*<|>.*/g, "").split("@");
  return { ok: true, mensaje: `Código enviado a ${u.slice(0, 2)}***@${d}. Vale ${VIGENCIA} minutos.` };
}

export async function verificarCodigo(proposito: string, clave: string, codigo: string) {
  const [p] = await db.select().from(codigosVerificacion).where(and(eq(codigosVerificacion.proposito, proposito), eq(codigosVerificacion.clave, clave)));
  if (!p || !p.hash) return { ok: false, mensaje: "No hay un código pendiente: pida uno nuevo." };
  // Sin hash = código consumido o invalidado (la fila se conserva).
  const invalidar = () => db.update(codigosVerificacion).set({ hash: "", vence: new Date(0) }).where(eq(codigosVerificacion.id, p.id));
  if (Date.now() > p.vence.getTime()) { await invalidar(); return { ok: false, mensaje: "El código venció. Pida uno nuevo." }; }
  const c = codigo.replace(/\D/g, ""), intentos = p.intentos + 1;
  const bien = c.length === 6 && (() => { const a = Buffer.from(p.hash), b = Buffer.from(h(c, p.sal, proposito, clave)); return a.length === b.length && timingSafeEqual(a, b); })();
  if (!bien) {
    if (intentos >= MAX_INTENTOS) { await invalidar(); return { ok: false, mensaje: "Demasiados intentos fallidos: el código se invalidó. Pida uno nuevo." }; }
    await db.update(codigosVerificacion).set({ intentos }).where(eq(codigosVerificacion.id, p.id));
    return { ok: false, mensaje: `Código incorrecto. Quedan ${MAX_INTENTOS - intentos} intento(s).` };
  }
  await invalidar();
  return { ok: true, mensaje: "Código correcto." };
}
