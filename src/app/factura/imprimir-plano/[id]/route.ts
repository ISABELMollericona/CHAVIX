import { autorizar } from "@/lib/auth/guard";
import { cargarDocumento, textoPlano } from "@/lib/siat/impresion";

/** FacturasController::imprimirPlano: texto de 40 columnas. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const a = await autorizar("ventas_facturacion|ventas_historial", "ver");
  if ("res" in a) return a.res;
  const doc = await cargarDocumento(Number((await ctx.params).id));
  if (!doc) return new Response("Factura no encontrada", { status: 404 });
  const t = textoPlano(doc).replace(/&/g, "&amp;").replace(/</g, "&lt;");
  return new Response(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>@media screen and (max-width:1023.98px){pre{font-size:12px!important;margin:0!important;padding:12px 8px!important;overflow-x:auto;box-sizing:border-box}}</style><pre style="font-size:16px;background:#fff;padding:20px 5mm;margin:0 5mm;font-weight:bold">${t}</pre>`, { headers: { "Content-Type": "text/html; charset=utf-8" } });
}
