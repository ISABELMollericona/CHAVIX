import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { configuraciones } from "@/db/schema";
import { autorizar } from "@/lib/auth/guard";
import { auditar } from "@/lib/nucleo/auditar";
import { esClaveSiatCentral } from "@/lib/nucleo/config-reglas";
import { inactivarConfig } from "@/lib/nucleo/configuraciones";

/** Inactiva (no borra): la fila se conserva con otra clave, así ninguna lectura por clave la encuentra. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const a = await autorizar("configuraciones", "estado");
  if ("res" in a) return a.res;
  const id = Number((await ctx.params).id);
  const [c] = await db.select().from(configuraciones).where(eq(configuraciones.id, id));
  if (!c) return NextResponse.json({ message: "Configuración no encontrada." }, { status: 404 });
  if (esClaveSiatCentral(c.clave)) return NextResponse.json({ success: false, message: "Esta clave la administra la configuración avanzada SIAT y no se inactiva desde aquí." }, { status: 422 });
  if (!c.activo) return NextResponse.json({ success: true, message: "La configuración ya estaba inactiva." });
  await inactivarConfig(id, c.clave);
  await auditar({ req, idUsuario: a.ok.usuario.id, modulo: "configuraciones", tabla: "configuraciones", registroId: id, operacion: "INACTIVAR_CONFIGURACION", accion: "UPDATE", antes: { clave: c.clave } });
  return NextResponse.json({ success: true, message: "Configuración inactivada." });
}
