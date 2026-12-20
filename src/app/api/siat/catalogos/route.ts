import { con } from "@/lib/ventas/api";

export const maxDuration = 60;

import { q, sql } from "@/lib/siat/db";
export const GET = con("impuestos|configuraciones", "ver", async (_a, req) => {
  const u = new URL(req.url); const t = u.searchParams.get("tipo");
  const rows = t ? await q(sql`SELECT codigo_clasificador, descripcion FROM sin_catalogos WHERE tipo = ${t} ORDER BY codigo_clasificador::text`)
                 : await q(sql`SELECT tipo, count(*)::int AS total FROM sin_catalogos GROUP BY tipo ORDER BY tipo`);
  return { success: true, data: rows };
});
