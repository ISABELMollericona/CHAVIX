import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { usuarios } from "@/db/schema";
import { autorizar } from "@/lib/auth/guard";
import { auditar } from "@/lib/nucleo/auditar";
import { Politica, denegarGestion } from "@/lib/nucleo/politica";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const a = await autorizar("usuariosyroles", "editar");
  if ("res" in a) return a.res;
  const op = a.ok.usuario;
  const id = Number((await ctx.params).id);
  const [u] = await db.select().from(usuarios).where(eq(usuarios.id, id));
  if (!u) return NextResponse.json({ message: "Usuario no encontrado." }, { status: 404 });
  if (u.id === op.id) return NextResponse.json({ ok: false, message: "No puedes desactivar tu propio usuario." }, { status: 422 });
  const pol = new Politica(op);
  if (!(await pol.puedeGestionarUsuario(u))) return denegarGestion("No tienes privilegios para modificar a este usuario.", op.id);
  if (u.estado && (await pol.esUltimoAdminActivo(u)))
    return NextResponse.json({ ok: false, message: "No se puede desactivar al ultimo administrador activo." }, { status: 422 });
  const nuevo = u.estado ? 0 : 1;
  await db.update(usuarios).set({ estado: nuevo, updatedAt: new Date() }).where(eq(usuarios.id, id));
  await auditar({ req, idUsuario: op.id, modulo: "usuariosyroles", tabla: "usuarios", registroId: id, operacion: "CAMBIAR_ESTADO_USUARIO", antes: { estado: u.estado }, despues: { estado: nuevo } });
  return NextResponse.json({ ok: true, msg: nuevo ? "Usuario activado" : "Usuario desactivado", estado: nuevo });
}
