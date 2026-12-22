import { autorizar } from "@/lib/auth/guard";
import { detalle } from "@/lib/ventas/cotizaciones";
import { datosEmpresaImpresion } from "@/lib/siat/empresa-impresion";
import { htmlCotizacionCarta } from "@/lib/impresion/ventas-carta";

/** GET /api/imprimir/cotizacion-carta/{id}?autoprint=1 — cotización en hoja carta (formato informe, sin firmas ni QR). */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const a = await autorizar("ventas_cotizacion", "ver");
  if ("res" in a) return a.res;
  const id = Number((await ctx.params).id);
  const c = Number.isFinite(id) ? await detalle(id) : null;
  if (!c) return new Response("Cotización no encontrada", { status: 404 });
  return new Response(htmlCotizacionCarta(c, await datosEmpresaImpresion()), { headers: { "Content-Type": "text/html; charset=utf-8" } });
}
