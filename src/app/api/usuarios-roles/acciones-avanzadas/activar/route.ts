import { NextResponse } from "next/server";
import { autorizarAdmin } from "@/lib/auth/guard";
import { auditar } from "@/lib/nucleo/auditar";
import { activarAccionesFuncionales } from "@/lib/nucleo/catalogo-permisos";

export async function POST(req: Request) {
  const a = await autorizarAdmin();
  if ("res" in a) return a.res;
  const r = await activarAccionesFuncionales();
  await auditar({ req, idUsuario: a.ok.usuario.id, modulo: "usuariosyroles", tabla: "permisos", registroId: 0, operacion: "ACTIVAR_ACCIONES_AVANZADAS", accion: "CREATE", despues: r });
  return NextResponse.json({
    ok: true,
    msg: r.creados.length ? `Se activaron ${r.creados.length} acciones avanzadas. Los roles que ya hacian esas operaciones las conservan.` : "No hay acciones avanzadas pendientes de activar.",
    creados: r.creados, otorgados: r.otorgados,
  });
}
