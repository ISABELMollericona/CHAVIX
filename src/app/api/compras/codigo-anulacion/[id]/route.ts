import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { compras } from "@/db/schema";
import { autorizar } from "@/lib/auth/guard";
import { enviarCodigo } from "@/lib/compras/codigo";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const a = await autorizar("compras_registrodecompra", "eliminar");
  if ("res" in a) return a.res;
  const id = Number((await ctx.params).id);
  const [c] = await db.select().from(compras).where(eq(compras.id, id));
  const f = (m: string, s = 422) => NextResponse.json({ success: false, message: m }, { status: s });
  if (!c) return f("Compra no encontrada.", 404);
  if (c.estado !== "ACTIVO") return f("La compra ya está anulada.");
  if (c.estadoEnvio.trim().toLowerCase() !== "pendiente") return f("No se puede anular localmente una compra cuyo estado de envío al SIAT ya cambió.");
  if (c.createdAt && Date.now() - c.createdAt.getTime() > 24 * 3600000) return f("Solo se pueden anular compras dentro de las primeras 24 horas.", 403);
  const r = await enviarCodigo("anular-compra", `compra:${id}:usuario:${a.ok.usuario.id}`, "Confirmación para anular una compra",
    `<p>Se solicitó anular la compra <b>#${id}</b> del proveedor <b>${(c.razonSocial ?? "").replace(/</g, "&lt;")}</b>.</p>`, req.headers.get("x-forwarded-for") ?? "");
  return NextResponse.json({ success: r.ok, mensaje: undefined, message: r.mensaje, ...("espera" in r ? { espera: r.espera } : {}) }, { status: r.ok ? 200 : 422 });
}
