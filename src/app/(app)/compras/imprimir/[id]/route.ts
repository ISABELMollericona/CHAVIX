import { autorizar } from "@/lib/auth/guard";
import { compraImpresion } from "@/lib/compras/impresion";

export async function GET(_: Request, ctx: { params: Promise<{ id: string }> }) {
  const a = await autorizar("compras_registrodecompra|compras_pedidos", "ver");
  if ("res" in a) return a.res;
  const html = await compraImpresion(Number((await ctx.params).id), a.ok.usuario.nombre);
  return new Response(html ?? "Compra no encontrada", { status: html ? 200 : 404, headers: { "Content-Type": "text/html; charset=utf-8" } });
}
