import { NextResponse } from "next/server";
import { autorizarAdmin } from "@/lib/auth/guard";
import { destinoEnmascarado, segundosRestantes } from "@/lib/comunes/acceso-avanzado";

export async function GET(req: Request) {
  const a = await autorizarAdmin();
  if ("res" in a) return NextResponse.json({ message: "No encontrado" }, { status: 404 });
  const seg = await segundosRestantes(a.ok.usuario.id, req.headers.get("user-agent"));
  return NextResponse.json({ success: true, activo: seg > 0, segundos: seg, destino: destinoEnmascarado() });
}
