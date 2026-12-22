import { con } from "@/lib/ventas/api";
import { q, sql } from "@/lib/siat/db";

/** Detalle de un envío: XML, datos usados, respuesta del SIN y línea de tiempo. Solo lectura. */
export const GET = con<{ id: string }>("impuestos|ventas_facturacion", "ver", async (_a, _r, p) => {
  const [f] = await q(sql`SELECT sf.*, f.numero_factura FROM siat_facturas sf LEFT JOIN facturas f ON f.id = sf.id_factura WHERE sf.id = ${Number(p.id) || 0}`);
  if (!f) return Response.json({ success: false, message: "Registro no encontrado" }, { status: 404 });
  return { success: true, factura: f };
});
