import { sql, type SQL } from "drizzle-orm";
import { db } from "@/db";

export type Fila = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

/** Ejecuta SQL crudo (tablas de otros módulos) y devuelve las filas. */
export async function filas(q: SQL): Promise<Fila[]> {
  const r = (await db.execute(q)) as unknown as Fila[] | { rows: Fila[] };
  return Array.isArray(r) ? r : r.rows;
}
export const N = (v: unknown) => Number(v ?? 0) || 0;
export const r2 = (v: number) => Math.round(v * 100) / 100;
export const hoy = () => new Date(Date.now() - 4 * 3600_000).toISOString().slice(0, 10);
export const sumar = (a: Fila[], k: string) => a.reduce((s, x) => s + N(x[k]), 0);
export const sqlRaw = (s: string) => sql.raw(s);

/** Fecha real de la venta (facturas nuevas guardan fecha_emision). */
export const FECHA_VENTA = sql.raw("DATE(COALESCE(f.fecha_emision, f.fecha) - interval '4 hours')");
export const IMPORTE_LINEA = sql.raw("COALESCE(df.subtotal, df.cantidad * df.precio_unitario)");

/** Stock consolidado por producto (suma de sucursales), como Sucursales::stockPorProducto(). */
export const STOCK_POR_PRODUCTO = sql`(SELECT id_producto, SUM(stock_total)::int AS stock_total, SUM(cantidad_disponible)::int AS cantidad_disponible FROM stock GROUP BY id_producto)`;

export function csv(cabeceras: string[], datos: unknown[][]): string {
  const esc = (v: unknown) => { const s = String(v ?? ""); return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return "\ufeff" + [cabeceras, ...datos].map((f) => f.map(esc).join(",")).join("\r\n");
}
