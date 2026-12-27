import { sql } from "drizzle-orm";
import { db } from "@/db";
import { conAcceso, json, q, pagina, envolver } from "@/lib/finanzas/http";

export const GET = (req: Request) => conAcceso("finanzas_conciliacion_bancaria", "ver", async () => {
  const p = q(req); const { page, limit, offset } = pagina(p, 50);
  const w = sql`WHERE 1=1 ${p.get("fecha_inicio") && p.get("fecha_fin") ? sql`AND m.fecha_movimiento BETWEEN ${p.get("fecha_inicio")} AND ${p.get("fecha_fin")}` : sql``} ${p.get("tipo") ? sql`AND m.tipo = ${p.get("tipo")}` : sql``}`;
  const n = async (query: ReturnType<typeof sql>) => Number(((await db.execute(query)).rows[0] as { s: string }).s);
  const total = await n(sql`SELECT COUNT(*) AS s FROM movimientos_bancarios m ${w}`);
  const rows = await db.execute(sql`SELECT m.*, to_char(m.fecha_movimiento,'YYYY-MM-DD') AS fecha_movimiento,
    COALESCE((SELECT json_agg(c) FROM conciliacion_bancaria c WHERE c.id_movimiento_banco = m.id), '[]'::json) AS conciliaciones
    FROM movimientos_bancarios m ${w} ORDER BY m.fecha_movimiento DESC, m.id DESC LIMIT ${limit} OFFSET ${offset}`);
  const estadisticas = {
    total_movimientos: total,
    // Las tarjetas respetan los mismos filtros que la tabla.
    conciliados: await n(sql`SELECT COUNT(*) AS s FROM movimientos_bancarios m ${w} AND EXISTS (SELECT 1 FROM conciliacion_bancaria c WHERE c.id_movimiento_banco = m.id AND c.estado = 'CONCILIADA')`),
    pendientes: await n(sql`SELECT COUNT(*) AS s FROM movimientos_bancarios m ${w} AND NOT EXISTS (SELECT 1 FROM conciliacion_bancaria c WHERE c.id_movimiento_banco = m.id AND c.estado <> 'PENDIENTE')`),
    variaciones: await n(sql`SELECT COUNT(*) AS s FROM movimientos_bancarios m ${w} AND EXISTS (SELECT 1 FROM conciliacion_bancaria c WHERE c.id_movimiento_banco = m.id AND c.estado = 'VARIACION_PENDIENTE')`),
    monto_total: await n(sql`SELECT COALESCE(SUM(m.monto),0) AS s FROM movimientos_bancarios m ${w}`),
    depositos: await n(sql`SELECT COALESCE(SUM(m.monto),0) AS s FROM movimientos_bancarios m ${w} AND m.tipo='DEPOSITO'`),
    retiros: await n(sql`SELECT COALESCE(SUM(m.monto),0) AS s FROM movimientos_bancarios m ${w} AND m.tipo='RETIRO'`),
  };
  return json({ movimientos: envolver(rows.rows, page, limit, total), estadisticas });
});
