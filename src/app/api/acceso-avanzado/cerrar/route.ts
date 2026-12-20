import { NextResponse } from "next/server";
import { autorizarAdmin } from "@/lib/auth/guard";
import { registrarAuditoria } from "@/lib/audit";
import { cerrar } from "@/lib/comunes/acceso-avanzado";

export async function POST(req: Request) {
  const a = await autorizarAdmin();
  if ("res" in a) return NextResponse.json({ message: "No encontrado" }, { status: 404 });
  await cerrar(a.ok.usuario.id);
  await registrarAuditoria({ idUsuario: a.ok.usuario.id, modulo: "acceso_avanzado", tabla: "acceso_avanzado", registroId: a.ok.usuario.id, accion: "CERRAR", req });
  return NextResponse.json({ success: true, message: "Acceso avanzado cerrado." });
}
