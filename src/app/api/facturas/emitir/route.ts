import { con } from "@/lib/ventas/api";

export const maxDuration = 60;

import { emitirFactura } from "@/lib/siat/emision";
export const POST = con("ventas_facturacion|impuestos", "crear", async (a, req) => {
  const b = (await req.json().catch(() => ({}))) as Record<string, any>;
  if (!b.id_factura) return Response.json({ success: false, message: "id_factura requerido" }, { status: 422 });
  const r = await emitirFactura(Number(b.id_factura), { idUsuario: a.usuario.id, sector: b.sector ?? null, pv: b.punto_venta ?? null, req });
  return Response.json(r, { status: r.success ? 200 : 422 });
});
