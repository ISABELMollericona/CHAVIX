import nodemailer from "nodemailer";

/**
 * Envío SMTP (equivalente a PhpMailerService). Variables de entorno:
 *   SMTP_HOST, SMTP_PORT (587), SMTP_SECURE ("true" para 465), SMTP_USER, SMTP_PASS,
 *   MAIL_FROM ("Empresa <correo@dominio>"; por defecto SMTP_USER).
 */
export type Adjunto = { filename: string; content: string | Buffer; contentType?: string };

export const smtpConfigurado = () => !!(process.env.SMTP_HOST && (process.env.MAIL_FROM || process.env.SMTP_USER));

export async function enviarCorreo(p: { para: string; asunto: string; html: string; adjuntos?: Adjunto[] }): Promise<{ ok: boolean; error?: string }> {
  if (!smtpConfigurado()) return { ok: false, error: "SMTP no configurado (SMTP_HOST / MAIL_FROM)" };
  const port = Number(process.env.SMTP_PORT || 587);
  const transporte = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: process.env.SMTP_SECURE === "true" || port === 465,
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
    connectionTimeout: 10_000,
    socketTimeout: 20_000,
  });
  try {
    await transporte.sendMail({
      from: process.env.MAIL_FROM || process.env.SMTP_USER,
      to: p.para,
      subject: p.asunto,
      html: p.html,
      attachments: p.adjuntos,
    });
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}
