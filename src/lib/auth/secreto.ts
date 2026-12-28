import { createHash } from "node:crypto";

/**
 * Secreto para firmar sesiones y códigos. Se usa AUTH_SECRET si está definido; si no, se deriva de la
 * conexión a la base, para que una instalación nueva funcione configurando solo los datos de Neon.
 */
export function secretoSesion(): string {
  if (process.env.AUTH_SECRET) return process.env.AUTH_SECRET;
  const url = process.env.DATABASE_URL;
  return url ? createHash("sha256").update(`chavix-sesion\u0000${url}`).digest("hex") : "";
}
