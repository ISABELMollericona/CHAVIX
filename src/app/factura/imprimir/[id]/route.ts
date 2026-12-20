import { autorizar } from "@/lib/auth/guard";
import { cargarDocumento, htmlCarta, htmlTicket } from "@/lib/siat/impresion";
import { datosEmpresaImpresion } from "@/lib/siat/empresa-impresion";

export const maxDuration = 60;

/** GET /factura/imprimir/{id}?formato=thermal|letter&autoprint=1 (FacturasController::imprimir). */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const a = await autorizar("ventas_facturacion|ventas_historial", "ver");
  if ("res" in a) return a.res;
  const id = Number((await ctx.params).id);
  const doc = Number.isFinite(id) ? await cargarDocumento(id) : null;
  if (!doc) return new Response("Factura no encontrada", { status: 404 });
  const formato = new URL(req.url).searchParams.get("formato") ?? "thermal";
  const html = formato === "letter" ? await htmlCarta(doc) : await htmlTicket(doc, { anchoMm: (await datosEmpresaImpresion()).anchoMm });
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8" } });
}
