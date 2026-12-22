/** Port de NumeracionFacturaService: contador propio por ambiente en `configuraciones` (siat_ultimo_numero_factura_{ambiente}). */
import { q, sql } from "./db";

export const clave = (amb: number) => `siat_ultimo_numero_factura_${amb}`;
export const numeroDe = (nf?: string | null) => { const m = String(nf ?? "").match(/^F-(\d+)$/); return m ? Number(m[1]) : null; };
export const formatear = (n: number) => "F-" + String(n).padStart(6, "0");

export async function mayorUsado(): Promise<number> {
  const [r] = await q<{ m: string | null }>(sql`SELECT MAX(NULLIF(regexp_replace(numero_factura, '[^0-9]', '', 'g'), '')::bigint)::text AS m FROM facturas WHERE numero_factura LIKE 'F-%'`);
  return Number(r?.m ?? 0);
}
export async function ultimo(amb: number): Promise<number> {
  const [r] = await q<{ valor: string }>(sql`SELECT valor FROM configuraciones WHERE clave = ${clave(amb)}`);
  return r?.valor != null && r.valor !== "" ? Number(r.valor) : mayorUsado();
}
/** Reserva el siguiente número de forma atómica (UPDATE … RETURNING). */
export async function siguiente(amb: number): Promise<number> {
  const k = clave(amb);
  const upd = await q<{ valor: string }>(sql`UPDATE configuraciones SET valor = (valor::bigint + 1)::text, updated_at = now() WHERE clave = ${k} AND valor ~ '^[0-9]+$' RETURNING valor`);
  if (upd[0]) return Number(upd[0].valor);
  const n = (await mayorUsado()) + 1;
  await q(sql`INSERT INTO configuraciones (clave, valor, tipo, grupo, created_at, updated_at) VALUES (${k}, ${String(n)}, 'string', 'siat', now(), now())
              ON CONFLICT (clave) DO UPDATE SET valor = EXCLUDED.valor, updated_at = now()`);
  return n;
}
