import { NextResponse } from "next/server";
import { autorizarAdmin } from "@/lib/auth/guard";
import { registrarAuditoria } from "@/lib/audit";
import { verificar } from "@/lib/comunes/acceso-avanzado";
import { leerJson, validacion } from "@/lib/nucleo/http";

export async function POST(req: Request) {
  const a = await autorizarAdmin();
  if ("res" in a) return NextResponse.json({ message: "No encontrado" }, { status: 404 });
  const b = await leerJson<{ codigo?: string }>(req);
  const codigo = String(b.codigo ?? "");
  if (!codigo || codigo.length > 12) return validacion({ codigo: ["El campo código es obligatorio (máx. 12)."] });
  const r = await verificar(a.ok.usuario.id, codigo, req.headers.get("user-agent"));
  await registrarAuditoria({ idUsuario: a.ok.usuario.id, modulo: "acceso_avanzado", tabla: "acceso_avanzado", registroId: a.ok.usuario.id, accion: r.ok ? "HABILITAR" : "VERIFICAR_FALLIDO", req });
  return NextResponse.json({ success: r.ok, message: r.mensaje, ...(r.hasta ? { segundos: r.hasta - Math.floor(Date.now() / 1000) } : {}) }, { status: r.ok ? 200 : 422 });
}
