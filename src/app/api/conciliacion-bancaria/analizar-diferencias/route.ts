import { sql } from "drizzle-orm";
import { db } from "@/db";
import { conAcceso, json } from "@/lib/finanzas/http";

export const GET = () => conAcceso("finanzas_conciliacion_bancaria", "ver", async () => {
  const r = await db.execute(sql`SELECT m.*, to_char(m.fecha_movimiento,'YYYY-MM-DD') AS fecha_movimiento,
    COALESCE((SELECT json_agg(c) FROM conciliacion_bancaria c WHERE c.id_movimiento_banco = m.id), '[]'::json) AS conciliaciones
    FROM movimientos_bancarios m WHERE NOT EXISTS (SELECT 1 FROM conciliacion_bancaria c WHERE c.id_movimiento_banco = m.id)
    OR EXISTS (SELECT 1 FROM conciliacion_bancaria c WHERE c.id_movimiento_banco = m.id AND c.estado = 'VARIACION_PENDIENTE')`);
  return json({ total_diferencias: r.rows.length, movimientos: r.rows });
});
