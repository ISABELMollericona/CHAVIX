import { NextResponse } from "next/server";
import { COOKIE_SESION, leerSesion } from "@/lib/auth/session";
import { auditar } from "@/lib/nucleo/auditar";

export async function POST(req: Request) {
  const s = await leerSesion();
  if (s) await auditar({ req, idUsuario: s.uid, modulo: "auth", tabla: "usuarios", registroId: s.uid, operacion: "LOGOUT", accion: "LOGOUT" });
  const res = NextResponse.redirect(new URL("/login", req.url), 303);
  res.cookies.delete(COOKIE_SESION);
  return res;
}
