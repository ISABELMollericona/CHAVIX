import { NextResponse } from "next/server";
import { autorizar } from "@/lib/auth/guard";
import { auditar } from "@/lib/nucleo/auditar";
import { leerJson } from "@/lib/nucleo/http";
import { anularCompra } from "@/lib/compras/servicio";
import { verificarCodigo } from "@/lib/compras/codigo";
import { manejarCompra } from "@/lib/compras/http";

export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const a = await autorizar("compras_registrodecompra", "eliminar");
  if ("res" in a) return a.res;
  const id = Number((await ctx.params).id);
  const { codigo } = await leerJson<{ codigo?: string }>(req);
  if (!codigo) return NextResponse.json({ success: false, message: "El código es obligatorio." }, { status: 422 });
  const v = await verificarCodigo("anular-compra", `compra:${id}:usuario:${a.ok.usuario.id}`, String(codigo));
  if (!v.ok) return NextResponse.json({ success: false, message: v.mensaje }, { status: 422 });
  try {
    const antes = await anularCompra(id, { id: a.ok.usuario.id });
    await auditar({ req, idUsuario: a.ok.usuario.id, modulo: "compras", tabla: "compras", registroId: id, operacion: "ANULAR_COMPRA", accion: "DELETE", antes, despues: { estado: "ANULADO" } });
    return NextResponse.json({ success: true, compra_id: id, message: "Compra anulada. El inventario se revirtió y la compra permanece en el historial." });
  } catch (e) { return manejarCompra(e); }
}
