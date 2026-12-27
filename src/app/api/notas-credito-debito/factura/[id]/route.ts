import { NextResponse } from "next/server";
import { con } from "@/lib/ventas/api";
import { q, sql } from "@/lib/siat/db";

/** Detalle de una factura para cargarla como "factura original" (NotaCreditoDebitoController@detalleFactura). */
export const GET = con<{ id: string }>("ventas_notacredito_debito", "ver", async (_a, _req, { id }) => {
  const fid = Number(id);
  if (!Number.isInteger(fid)) return NextResponse.json({ error: "Factura no encontrada" }, { status: 404 });
  const [f] = await q<any>(sql`SELECT f.id, ((COALESCE(f.fecha, f.fecha_emision)) - interval '4 hours')::date::text AS fecha_bo, f.total, COALESCE(c.nit_ci, f.cliente_nit_ci, '') AS nit, COALESCE(c.nombre, f.cliente_nombre, '') AS nombre
    FROM facturas f LEFT JOIN clientes c ON c.id = f.id_cliente WHERE f.id = ${fid}`);
  if (!f) return NextResponse.json({ error: "Factura no encontrada" }, { status: 404 });
  const det = await q<any>(sql`SELECT d.id_producto, p."Nombre_comercial" AS nombre_comercial, COALESCE(ff.nombre, '') AS forma, COALESCE(m.nombre, '') AS marca, COALESCE(u.nombre, '') AS unidad,
      d.cantidad, d.precio_unitario, d.subtotal
    FROM detalle_factura d LEFT JOIN productos p ON p.id = d.id_producto
    LEFT JOIN forma_farmaceutica ff ON ff.id = p.id_forma_farmaceutica LEFT JOIN marca m ON m.id = p.id_marca LEFT JOIN unidad_medida u ON u.id = p.id_unidad_medida
    WHERE d.id_factura = ${fid} ORDER BY d.id`);
  // las marcas se guardan en UTC sin zona: la fecha de la factura es la de Bolivia (UTC-4)
  const fecha = f.fecha_bo;
  return {
    factura: { id: f.id, nro_factura: f.id, nit: f.nit, nombre: f.nombre, fecha: fecha ?? "", total: f.total ?? 0 },
    detalles: det.map((d) => ({
      id_producto: d.id_producto, nombre_comercial: d.nombre_comercial ?? "", forma_farmaceutica: d.forma, marca: d.marca, cantidad: Number(d.cantidad ?? 0), unidad_medida: d.unidad,
      precio_unitario: Number(d.precio_unitario ?? 0), dto_porcentaje: 0, dto: Math.max(0, Math.round((Number(d.cantidad ?? 0) * Number(d.precio_unitario ?? 0) - Number(d.subtotal ?? 0)) * 100) / 100), sub_total: Number(d.subtotal ?? 0), vencimiento: "", existencia: 0,
    })),
  };
});
