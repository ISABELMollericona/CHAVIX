import { sql } from "drizzle-orm";
import { db } from "@/db";
import { conAcceso, json, q, pagina, envolver } from "@/lib/finanzas/http";

export const GET = (req: Request) => conAcceso("finanzas_conciliacion_bancaria", "ver", async () => {
  const { page, limit, offset } = pagina(q(req), 50);
  const total = Number(((await db.execute(sql`SELECT COUNT(*) AS n FROM conciliacion_bancaria`)).rows[0] as { n: string }).n);
  const r = await db.execute(sql`SELECT c.*, (SELECT row_to_json(m) FROM movimientos_bancarios m WHERE m.id = c.id_movimiento_banco) AS movimiento_bancario,
    (SELECT row_to_json(f) FROM facturas f WHERE f.id = c.id_factura) AS factura, (SELECT row_to_json(k) FROM compras k WHERE k.id = c.id_compra) AS compra,
    (SELECT json_build_object('id', u.id, 'nombre', u.nombre) FROM usuarios u WHERE u.id = c.id_usuario) AS usuario
    FROM conciliacion_bancaria c ORDER BY c.fecha_conciliacion DESC NULLS LAST LIMIT ${limit} OFFSET ${offset}`);
  return json(envolver(r.rows, page, limit, total));
});
