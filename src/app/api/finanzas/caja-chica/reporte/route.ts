import { sql } from "drizzle-orm";
import { db } from "@/db";
import { conAcceso, json, q, hoy, inicioMes } from "@/lib/finanzas/http";

export const GET = (req: Request) => conAcceso("finanzas", "ver", async () => {
  const p = q(req); const desde = p.get("fecha_desde") || inicioMes(), hasta = p.get("fecha_hasta") || hoy();
  const a = await db.execute(sql`SELECT estado, COUNT(*)::int AS cantidad, SUM(monto_fondo) AS solicitado, SUM(monto_gasto) AS gastado FROM caja_chica WHERE (fecha_solicitud - interval '4 hours')::date BETWEEN ${desde} AND ${hasta} GROUP BY estado`);
  const b = await db.execute(sql`SELECT u.nombre AS name, COUNT(*)::int AS solicitudes, COALESCE(SUM(c.monto_fondo) FILTER (WHERE c.estado NOT ILIKE 'RECHAZAD%'),0) AS total_solicitado, SUM(c.monto_gasto) AS total_gastado
    FROM caja_chica c JOIN usuarios u ON u.id = c.id_usuario WHERE (c.fecha_solicitud - interval '4 hours')::date BETWEEN ${desde} AND ${hasta} GROUP BY u.id, u.nombre`);
  return json({ resumen_por_estado: a.rows, resumen_por_usuario: b.rows });
});
