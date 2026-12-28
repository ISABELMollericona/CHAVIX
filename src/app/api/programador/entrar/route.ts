import { NextResponse } from "next/server";
import { COOKIE_PROGRAMADOR, MINUTOS, claveCorrecta, crearPase, duenoActual, mismoOrigen, noExiste } from "@/lib/programador/acceso";
import { auditar } from "@/lib/nucleo/auditar";

// Máximo 5 intentos fallidos cada 5 minutos (en memoria por instancia).
const fallos = new Map<number, { n: number; hasta: number }>();
const opciones = (maxAge: number) => ({ httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict" as const, path: "/", maxAge });

export async function POST(req: Request) {
  const u = await duenoActual();
  if (!u || !mismoOrigen(req)) return noExiste();
  const reg = fallos.get(u.id);
  const vigente = reg && reg.hasta > Date.now() ? reg : null;
  if (vigente && vigente.n >= 5) return NextResponse.json({ success: false, message: "Demasiados intentos. Espera 5 minutos." }, { status: 429 });
  const cuerpo = (await req.json().catch(() => null)) as { clave?: unknown } | null;
  const ok = typeof cuerpo?.clave === "string" && claveCorrecta(cuerpo.clave);
  await auditar({ req, idUsuario: u.id, modulo: "programador", tabla: "acceso", operacion: ok ? "ENTRADA" : "ENTRADA_FALLIDA", accion: "LOGIN" });
  if (!ok) {
    fallos.set(u.id, { n: (vigente?.n ?? 0) + 1, hasta: Date.now() + 5 * 60_000 });
    return NextResponse.json({ success: false, message: "Clave incorrecta." }, { status: 403 });
  }
  fallos.delete(u.id);
  const res = NextResponse.json({ success: true });
  res.cookies.set(COOKIE_PROGRAMADOR, await crearPase(u.id), opciones(MINUTOS * 60));
  return res;
}

/** "Cerrar" la zona del programador. */
export async function DELETE(req: Request) {
  if (!(await duenoActual()) || !mismoOrigen(req)) return noExiste();
  const res = NextResponse.json({ success: true });
  res.cookies.set(COOKIE_PROGRAMADOR, "", opciones(0));
  return res;
}
