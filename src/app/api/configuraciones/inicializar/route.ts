import { NextResponse } from "next/server";
import { autorizar } from "@/lib/auth/guard";
import { auditar } from "@/lib/nucleo/auditar";
import { DEFAULTS } from "@/lib/nucleo/config-reglas";
import { db } from "@/db";
import { configuraciones } from "@/db/schema";

export async function POST(req: Request) {
  const a = await autorizar("configuraciones", "editar");
  if ("res" in a) return a.res;
  const nuevos = await db.insert(configuraciones).values(DEFAULTS).onConflictDoNothing({ target: configuraciones.clave }).returning({ id: configuraciones.id });
  await auditar({ req, idUsuario: a.ok.usuario.id, modulo: "configuraciones", tabla: "configuraciones", registroId: 0, operacion: "INICIALIZAR_CONFIGURACIONES", accion: "CREATE", despues: { nuevos: nuevos.length } });
  return NextResponse.json({ success: true, message: `${nuevos.length} configuraciones inicializadas. ${DEFAULTS.length - nuevos.length} ya existían.` });
}
