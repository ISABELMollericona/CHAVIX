import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { usuarios } from "@/db/schema";
import { autorizar } from "@/lib/auth/guard";
import { auditar } from "@/lib/nucleo/auditar";
import { Politica, denegarGestion } from "@/lib/nucleo/politica";

/** "Eliminar" = baja lógica (estado 0) para conservar el historial. */
export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const a = await autorizar("usuariosyroles", "estado");
  if ("res" in a) return a.res;
  const op = a.ok.usuario;
  const id = Number((await ctx.params).id);
  const [u] = await db.select().from(usuarios).where(eq(usuarios.id, id));
  if (!u) return NextResponse.json({ message: "Usuario no encontrado." }, { status: 404 });
  if (u.id === op.id) return NextResponse.json({ ok: false, message: "No puedes desactivar tu propio usuario." }, { status: 422 });
  const pol = new Politica(op);
  if (!(await pol.puedeGestionarUsuario(u))) return denegarGestion("No tienes privilegios para desactivar a este usuario.", op.id);
  if (await pol.esUltimoAdminActivo(u))
    return NextResponse.json({ ok: false, message: "No se puede desactivar al ultimo administrador activo." }, { status: 422 });
  await db.update(usuarios).set({ estado: 0, updatedAt: new Date() }).where(eq(usuarios.id, id));
  await auditar({ req, idUsuario: op.id, modulo: "usuariosyroles", tabla: "usuarios", registroId: id, operacion: "BAJA_USUARIO", accion: "DELETE", antes: { estado: u.estado }, despues: { estado: 0 } });
  return NextResponse.json({ ok: true, msg: "Usuario desactivado correctamente", estado: 0 });
}
