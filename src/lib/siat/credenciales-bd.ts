/** Credenciales SIAT guardadas desde Configuración (tabla siat_credenciales). Mandan sobre las variables de entorno. */
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "crypto";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { setCredencialesBD, type CredAmbiente } from "./config";

const clave = () => createHash("sha256").update(process.env.CREDENCIALES_CLAVE || process.env.DATABASE_URL || "").digest();
export function cifrar(t: string) {
  const iv = randomBytes(12), c = createCipheriv("aes-256-gcm", clave(), iv);
  const d = Buffer.concat([c.update(t, "utf8"), c.final()]);
  return [iv, c.getAuthTag(), d].map((b) => b.toString("base64")).join(".");
}
export function descifrar(s: string) {
  try {
    const [iv, tag, d] = s.split(".").map((x) => Buffer.from(x, "base64"));
    const c = createDecipheriv("aes-256-gcm", clave(), iv); c.setAuthTag(tag);
    return Buffer.concat([c.update(d), c.final()]).toString("utf8");
  } catch { return ""; }
}

let leido = 0, tabla = false;
export async function asegurarTabla() {
  if (tabla) return;
  await db.execute(sql`CREATE TABLE IF NOT EXISTS siat_credenciales (ambiente smallint PRIMARY KEY, token text, codigo_sistema varchar(100),
    nit varchar(20), modalidad smallint, activo boolean NOT NULL DEFAULT false, actualizado_por varchar(150), updated_at timestamp NOT NULL DEFAULT now())`);
  tabla = true;
}
/** Se relee como máximo cada 15 s (cada instancia del servidor tiene su copia). Si la BD falla, queda el .env. */
export async function cargarCredenciales(forzar = false) {
  if (!forzar && Date.now() - leido < 15_000) return;
  try {
    await asegurarTabla();
    const r = (await db.execute(sql`SELECT * FROM siat_credenciales`)).rows as Record<string, any>[];
    const porAmb: Record<number, CredAmbiente> = {};
    let activo: 1 | 2 | undefined;
    for (const f of r) {
      const a = Number(f.ambiente) as 1 | 2;
      porAmb[a] = { token: f.token ? descifrar(f.token) : "", codigoSistema: f.codigo_sistema ?? "", nit: f.nit ?? "", modalidad: Number(f.modalidad) || 0 };
      if (f.activo) activo = a;
    }
    setCredencialesBD({ activo, porAmb });
    leido = Date.now();
  } catch (e) { console.error("siat_credenciales:", (e as Error).message); }
}
