import { sql } from "drizzle-orm";
import { db } from "@/db";
import { conAcceso, json, q } from "@/lib/finanzas/http";

// Documentos que se pueden vincular a un movimiento bancario (últimos 200 de cada tipo).
export const GET = (req: Request) => conAcceso("finanzas_conciliacion_bancaria", "ver", async () => {
  const r = q(req).get("tipo") === "compra"
    ? await db.execute(sql`SELECT c.id, COALESCE(NULLIF(c.nro_factura, ''), '#' || c.id) AS numero, COALESCE(c.razon_social, '') AS nombre, c.importe_total AS total,
        to_char(c.fecha_factura, 'DD/MM/YYYY') AS fecha FROM compras c WHERE c.estado = 'ACTIVO' ORDER BY c.id DESC LIMIT 200`)
    : await db.execute(sql`SELECT f.id, COALESCE(f.numero_factura, '#' || f.id) AS numero, COALESCE(cl.nombre, '') AS nombre, f.total,
        to_char(COALESCE(f.fecha_emision, f.fecha) - interval '4 hours', 'DD/MM/YYYY') AS fecha FROM facturas f LEFT JOIN clientes cl ON cl.id = f.id_cliente
        WHERE f.estado = 'EMITIDA' ORDER BY f.id DESC LIMIT 200`);
  return json({ success: true, documentos: r.rows });
});
