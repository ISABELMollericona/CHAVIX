import { sql } from "drizzle-orm";
import { db } from "@/db";
import { conAcceso, json } from "@/lib/finanzas/http";

export const GET = (_r: Request, ctx: { params: Promise<{ id: string }> }) => conAcceso("finanzas_conciliacion_bancaria", "ver", async () => {
  const id = Number((await ctx.params).id);
  const r = await db.execute(sql`SELECT m.*, COALESCE((SELECT json_agg(json_build_object('id', c.id, 'estado', c.estado, 'diferencia', c.diferencia, 'observacion_problema', c.observacion_problema,
    'factura', (SELECT row_to_json(f) FROM facturas f WHERE f.id = c.id_factura), 'compra', (SELECT row_to_json(k) FROM compras k WHERE k.id = c.id_compra))) FROM conciliacion_bancaria c WHERE c.id_movimiento_banco = m.id), '[]'::json) AS conciliaciones
    FROM movimientos_bancarios m WHERE m.id = ${id}`);
  if (!r.rows.length) return json({ error: "Movimiento no encontrado" }, 404);
  return json(r.rows[0]);
});
