import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { productoProveedor } from "@/db/schema";
import { autorizar } from "@/lib/auth/guard";
import { auditar } from "@/lib/nucleo/auditar";

export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const a = await autorizar("compras_proveedores", "editar");
  if ("res" in a) return a.res;
  const id = Number((await ctx.params).id);
  const [antes] = await db.select().from(productoProveedor).where(eq(productoProveedor.id, id));
  if (!antes) return NextResponse.json({ success: false, message: "Registro no encontrado." }, { status: 404 });
  await db.delete(productoProveedor).where(eq(productoProveedor.id, id));
  await auditar({ req, idUsuario: a.ok.usuario.id, modulo: "compras", tabla: "producto_proveedor", registroId: id, operacion: "ELIMINAR_PRODUCTO_PROVEEDOR", accion: "DELETE", antes });
  return NextResponse.json({ success: true });
}
