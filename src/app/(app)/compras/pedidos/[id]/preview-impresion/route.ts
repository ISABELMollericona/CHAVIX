import { autorizar } from "@/lib/auth/guard";
import { datosPedido, pedidoCarta, pedidoSelector, pedidoTermico } from "@/lib/compras/impresion";

const H = { "Content-Type": "text/html; charset=utf-8" };
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const a = await autorizar("compras_pedidos|compras_registrodecompra|compras_proveedores|compras_informes_reportes", "ver");
  if ("res" in a) return a.res;
  const id = Number((await ctx.params).id);
  const x = await datosPedido(id);
  if (!x) return new Response("<h3>Pedido no encontrado</h3>", { status: 404, headers: H });
  const url = new URL(req.url); const f = url.searchParams.get("formato");
  return new Response(f === "letter" ? pedidoCarta(x) : f === "thermal" ? pedidoTermico(x) : pedidoSelector(x, url.pathname), { headers: H });
}
