import { con } from "@/lib/ventas/api";
import { q, sql } from "@/lib/siat/db";

export const GET = con<{ id: string }>("impuestos|ventas_facturacion", "ver", async (_a, _r, p) => {
  const id = Number(p.id) || 0;
  const [lote] = await q(sql`SELECT * FROM siat_paquetes WHERE id = ${id}`);
  if (!lote) return Response.json({ success: false, message: "Lote no encontrado" }, { status: 404 });
  const facturas = await q(sql`SELECT id, id_factura, cuf, estado_siat, mensaje_error, xml_generado FROM siat_facturas WHERE paquete_id = ${id} ORDER BY id`);
  return { success: true, lote, facturas };
});
