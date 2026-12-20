import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { roles } from "@/db/schema";
import { autorizar } from "@/lib/auth/guard";
import { auditar } from "@/lib/nucleo/auditar";
import { Politica, denegarGestion } from "@/lib/nucleo/politica";

/** Alterna el estado del rol (activar/desactivar), como el original. */
export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const a = await autorizar("usuariosyroles", "estado");
  if ("res" in a) return a.res;
  const op = a.ok.usuario;
  const id = Number((await ctx.params).id);
  const [rol] = await db.select().from(roles).where(eq(roles.id, id));
  if (!rol) return NextResponse.json({ message: "Rol no encontrado." }, { status: 404 });
  if (!(await new Politica(op).puedeEditarRol(rol))) return denegarGestion("No tienes privilegios para modificar este rol.", op.id);
  const nuevo = rol.estado ? 0 : 1;
  await db.update(roles).set({ estado: nuevo, updatedAt: new Date() }).where(eq(roles.id, id));
  await auditar({ req, idUsuario: op.id, modulo: "usuariosyroles", tabla: "roles", registroId: id, operacion: "CAMBIAR_ESTADO_ROL", antes: { estado: rol.estado }, despues: { estado: nuevo } });
  return NextResponse.json({ ok: true, msg: nuevo ? "Rol activado" : "Rol desactivado" });
}
