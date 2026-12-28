import { autorizar } from "@/lib/auth/guard";
import { detalle } from "@/lib/ventas/cotizaciones";
import { datosEmpresaImpresion } from "@/lib/siat/empresa-impresion";
import { htmlCotizacionCarta } from "@/lib/impresion/ventas-carta";
import { htmlCotizacionTicket } from "@/lib/impresion/cotizacion-ticket";
import { offsetTicketMm } from "@/components/comunes/TicketAlineacion";

/** GET /api/imprimir/cotizacion-carta/{id}?autoprint=1&formato=thermal — cotización en hoja carta o ticket, con el formato de la factura. */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const a = await autorizar("ventas_cotizacion", "ver");
  if ("res" in a) return a.res;
  const id = Number((await ctx.params).id);
  const c = Number.isFinite(id) ? await detalle(id) : null;
  if (!c) return new Response("Cotización no encontrada", { status: 404 });
  const emp = await datosEmpresaImpresion();
  const html = new URL(req.url).searchParams.get("formato") === "thermal" ? htmlCotizacionTicket(c, emp, await offsetTicketMm()) : htmlCotizacionCarta(c, emp);
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8" } });
}
