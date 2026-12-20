import { con } from "@/lib/ventas/api";

export const maxDuration = 60;

import { xmlDeFactura } from "@/lib/siat/emision";
export const GET = con<{ id: string }>("ventas_facturacion|impuestos", "ver", async (_a, _req, p) => {
  const xml = await xmlDeFactura(Number(p.id));
  if (!xml) return Response.json({ success: false, message: "XML no disponible" }, { status: 404 });
  return new Response(xml, { headers: { "Content-Type": "application/xml; charset=utf-8", "Content-Disposition": `attachment; filename="factura_${p.id}.xml"` } });
});
