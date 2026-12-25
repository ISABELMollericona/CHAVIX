import { sql } from "drizzle-orm";
import { db } from "@/db";

/** Adjunta `detalles` (con `cuenta`) a cada asiento, como LibroDiario::with('detalles.cuenta'). */
export async function detallesDe(asientos: Record<string, unknown>[]) {
  if (!asientos.length) return asientos;
  const ids = asientos.map((a) => Number(a.id));
  const r = await db.execute(sql`SELECT d.*, row_to_json(c) AS cuenta FROM detalle_libro_diario d
    LEFT JOIN plan_cuentas c ON c.id = d.id_cuenta WHERE d.activo AND d.id_asiento IN (${sql.join(ids.map((i) => sql`${i}`), sql`, `)}) ORDER BY d.id`);
  const por = new Map<number, unknown[]>();
  for (const d of r.rows as Record<string, unknown>[]) {
    const k = Number(d.id_asiento); if (!por.has(k)) por.set(k, []); por.get(k)!.push(d);
  }
  return asientos.map((a) => ({ ...a, detalles: por.get(Number(a.id)) ?? [] }));
}
