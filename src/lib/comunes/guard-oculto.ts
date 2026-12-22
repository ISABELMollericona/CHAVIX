import { NextResponse } from "next/server";
import { autorizarAdmin } from "@/lib/auth/guard";
import { activo } from "@/lib/comunes/acceso-avanzado";

/** Middleware `admin.oculto` + `acceso.avanzado`: 404 a quien no es admin; 403 si falta el acceso avanzado vigente. */
export async function guardaPanelOculto(req: Request) {
  const a = await autorizarAdmin();
  if ("res" in a) return { res: NextResponse.json({ message: "No encontrado" }, { status: 404 }) };
  if (!(await activo(a.ok.usuario.id, req.headers.get("user-agent"))))
    return { res: NextResponse.json({ success: false, message: "Acceso avanzado requerido.", codigo: "ACCESO_AVANZADO_REQUERIDO" }, { status: 403 }) };
  return a;
}

/** Solo `acceso.avanzado`: 403 con el código que la pantalla reconoce para abrir la ventana del correo. */
export async function exigirCodigo(uid: number, req: Request) {
  if (await activo(uid, req.headers.get("user-agent"))) return null;
  return NextResponse.json({ success: false, message: "Se requiere el código enviado al correo.", codigo: "ACCESO_AVANZADO_REQUERIDO" }, { status: 403 });
}
