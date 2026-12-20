import { NextResponse } from "next/server";
import { autorizarAdmin } from "@/lib/auth/guard";
import { registrarAuditoria } from "@/lib/audit";
import { solicitar } from "@/lib/comunes/acceso-avanzado";

export async function POST(req: Request) {
  const a = await autorizarAdmin();
  if ("res" in a) return NextResponse.json({ message: "No encontrado" }, { status: 404 });
  const u = a.ok.usuario;
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "";
  const r = await solicitar(u.id, u.nombre || String(u.id), ip);
  await registrarAuditoria({ idUsuario: u.id, modulo: "acceso_avanzado", tabla: "acceso_avanzado", registroId: u.id, accion: "SOLICITAR_CODIGO", despues: { ok: r.ok }, req });
  return NextResponse.json({ success: r.ok, message: r.mensaje, ...(r.espera ? { espera: r.espera } : {}) }, { status: r.ok ? 200 : 422 });
}
