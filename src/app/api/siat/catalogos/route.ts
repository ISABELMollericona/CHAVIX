import { con } from "@/lib/ventas/api";

export const maxDuration = 60;

import { q, sql } from "@/lib/siat/db";
export const GET = con("impuestos|configuraciones", "ver", async (_a, req) => {
  const u = new URL(req.url); const t = u.searchParams.get("tipo");
  // Columnas reales de sin_catalogos (catalogo/codigo); las filas inactivas no se muestran.
  const rows = t ? await q(sql`SELECT codigo AS codigo_clasificador, descripcion FROM sin_catalogos WHERE activo AND catalogo = ${t} ORDER BY codigo`)
                 : await q(sql`SELECT catalogo AS tipo, count(*)::int AS total FROM sin_catalogos WHERE activo GROUP BY catalogo ORDER BY catalogo`);
  return { success: true, data: rows };
});
