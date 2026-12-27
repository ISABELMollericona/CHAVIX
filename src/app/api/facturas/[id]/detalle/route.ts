import { sql } from "drizzle-orm";
import { db } from "@/db";
import { con } from "@/lib/ventas/api";

export const GET = con<{ id: string }>("ventas_facturacion|ventas_historial", "ver", async (_a, _req, p) => {
  const id = Number(p.id);
  if (!Number.isInteger(id)) return Response.json({ message: "Identificador inválido" }, { status: 422 });
  const [f] = (await db.execute(sql`SELECT f.id, f.estado, f.estado_siat, f.total, COALESCE(f.fecha_emision, f.fecha) AS fecha, f.motivo_anulacion, f.fecha_anulacion,
      COALESCE(f.cliente_nombre, c.nombre, 'CONSUMIDOR FINAL') AS cliente_nombre, COALESCE(f.cliente_nit_ci, c.nit_ci, '1') AS cliente_nit
    FROM facturas f LEFT JOIN clientes c ON c.id = f.id_cliente WHERE f.id = ${id}`)).rows as Record<string, unknown>[];
  if (!f) return Response.json({ message: "Factura no encontrada" }, { status: 404 });
  const detalles = (await db.execute(sql`SELECT d.id, d.id_producto AS producto_id, p."Nombre_comercial" AS producto_nombre, p.codigo AS producto_codigo,
      d.cantidad, d.precio_unitario, d.subtotal, d.numero_lote, d.fecha_vencimiento::text AS fecha_vencimiento
    FROM detalle_factura d LEFT JOIN productos p ON p.id = d.id_producto WHERE d.id_factura = ${id} ORDER BY d.id`)).rows;
  // Las horas se guardan en UTC.
  const utc = (v: unknown) => (v ? new Date(String(v).replace(" ", "T") + "Z").toISOString() : null);
  return { ...f, fecha: utc(f.fecha), fecha_anulacion: utc(f.fecha_anulacion), detalles };
});
