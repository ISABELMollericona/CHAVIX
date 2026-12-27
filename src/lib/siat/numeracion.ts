/** Port de NumeracionFacturaService: contador propio por ambiente en `configuraciones` (siat_ultimo_numero_factura_{ambiente}). */
import { q, sql } from "./db";

export const clave = (amb: number) => `siat_ultimo_numero_factura_${amb}`;
export const numeroDe = (nf?: string | null) => { const m = String(nf ?? "").match(/^F-(\d+)$/); return m ? Number(m[1]) : null; };
export const formatear = (n: number) => "F-" + String(n).padStart(6, "0");

/** Facturas del ambiente `f`: las enviadas a ese ambiente o las que aún no tienen registro SIAT. */
export const enAmbiente = (amb: number) => sql`(EXISTS (SELECT 1 FROM siat_facturas s WHERE s.id_factura = f.id AND s.codigo_ambiente_usado = ${amb})
  OR NOT EXISTS (SELECT 1 FROM siat_facturas s WHERE s.id_factura = f.id))`;

/** Mayor número usado por el ambiente: cada uno lleva su serie (los de Pruebas no cuentan para Producción). */
export async function mayorUsado(amb: number): Promise<number> {
  const [r] = await q<{ m: string | null }>(sql`SELECT MAX(regexp_replace(f.numero_factura, '[^0-9]', '', 'g')::bigint)::text AS m FROM facturas f WHERE f.numero_factura ~ '^F-[0-9]+$' AND ${enAmbiente(amb)}`);
  return Number(r?.m ?? 0);
}
export async function ultimo(amb: number): Promise<number> {
  const [r] = await q<{ valor: string }>(sql`SELECT valor FROM configuraciones WHERE clave = ${clave(amb)}`);
  return r?.valor != null && r.valor !== "" ? Number(r.valor) : mayorUsado(amb);
}
/** Reserva el siguiente número de forma atómica (UPDATE … RETURNING). */
export async function siguiente(amb: number): Promise<number> {
  const k = clave(amb);
  const upd = await q<{ valor: string }>(sql`UPDATE configuraciones SET valor = (valor::bigint + 1)::text, updated_at = now() WHERE clave = ${k} AND valor ~ '^[0-9]+$' RETURNING valor`);
  if (upd[0]) return Number(upd[0].valor);
  const n = (await mayorUsado(amb)) + 1;
  // Si otra emisión creó el contador entre medio, se sigue desde ese valor (no se repite el número).
  const [r] = await q<{ valor: string }>(sql`INSERT INTO configuraciones (clave, valor, tipo, grupo, created_at, updated_at) VALUES (${k}, ${String(n)}, 'string', 'siat', now(), now())
              ON CONFLICT (clave) DO UPDATE SET valor = CASE WHEN configuraciones.valor ~ '^[0-9]+$' THEN (configuraciones.valor::bigint + 1)::text ELSE EXCLUDED.valor END, updated_at = now()
              RETURNING valor`);
  return Number(r.valor);
}
