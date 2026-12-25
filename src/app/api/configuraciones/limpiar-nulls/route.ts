import { NextResponse } from "next/server";
import { and, eq, isNull, or } from "drizzle-orm";
import { db } from "@/db";
import { configuraciones } from "@/db/schema";
import { autorizar } from "@/lib/auth/guard";
import { auditar } from "@/lib/nucleo/auditar";
import { DEFAULTS } from "@/lib/nucleo/config-reglas";

export async function POST(req: Request) {
  const a = await autorizar("configuraciones", "editar");
  if ("res" in a) return a.res;
  const defs = new Map(DEFAULTS.map((d) => [d.clave, d]));
  const filas = await db.select().from(configuraciones).where(and(eq(configuraciones.activo, true), or(isNull(configuraciones.valor), eq(configuraciones.valor, "null"))));
  let n = 0;
  for (const c of filas) {
    const d = defs.get(c.clave);
    if (d && d.valor !== "") { await db.update(configuraciones).set({ valor: d.valor, updatedAt: new Date() }).where(eq(configuraciones.id, c.id)); n++; }
  }
  await auditar({ req, idUsuario: a.ok.usuario.id, modulo: "configuraciones", tabla: "configuraciones", registroId: 0, operacion: "LIMPIAR_NULLS", despues: { corregidas: n } });
  return NextResponse.json({ success: true, message: `${n} configuraciones corregidas.` });
}
