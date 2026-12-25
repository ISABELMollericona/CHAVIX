import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { productoProveedor } from "@/db/schema";
import { autorizar } from "@/lib/auth/guard";
import { auditar } from "@/lib/nucleo/auditar";

/** Activa / inactiva la relación (no se borra). */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const a = await autorizar("compras_proveedores", "editar");
  if ("res" in a) return a.res;
  const id = Number((await ctx.params).id);
  const [antes] = await db.select().from(productoProveedor).where(eq(productoProveedor.id, id));
  if (!antes) return NextResponse.json({ success: false, message: "Registro no encontrado." }, { status: 404 });
  const activo = !antes.activo;
  await db.update(productoProveedor).set({ activo, ...(activo ? {} : { esPrincipal: false }), updatedAt: new Date() }).where(eq(productoProveedor.id, id));
  await auditar({ req, idUsuario: a.ok.usuario.id, modulo: "compras", tabla: "producto_proveedor", registroId: id, operacion: "CAMBIAR_ESTADO_PRODUCTO_PROVEEDOR", accion: "UPDATE", antes: { activo: antes.activo }, despues: { activo } });
  return NextResponse.json({ success: true, activo });
}
