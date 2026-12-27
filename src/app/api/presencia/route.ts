import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { randomUUID } from "crypto";
import { autenticado, autorizarAdmin } from "@/lib/auth/guard";
import { leerJson } from "@/lib/nucleo/http";
import { COOKIE_EQUIPO, nombrePantalla, registrarPresencia, usuariosEnLinea } from "@/lib/nucleo/presencia";

/** Latido de la web: cada pantalla abierta informa dónde está el usuario. */
export async function POST(req: Request) {
  const a = await autenticado();
  if ("res" in a) return a.res;
  const b = await leerJson<{ ruta?: unknown; detalle?: unknown; oculto?: unknown; inactivo?: unknown; pestana?: unknown }>(req);
  const ruta = String(b.ruta ?? "/").split("?")[0];
  const jar = await cookies();
  const equipo = jar.get(COOKIE_EQUIPO)?.value || randomUUID();
  await registrarPresencia({
    idUsuario: a.ok.usuario.id, equipo, origen: "web", ruta, pantalla: nombrePantalla(ruta),
    pestana: String(b.pestana ?? ""), detalle: b.detalle ? String(b.detalle) : null,
    oculto: b.oculto === true, inactivoSeg: Number(b.inactivo) || 0,
    ip: req.headers.get("x-forwarded-for")?.split(",")[0]?.trim(), userAgent: req.headers.get("user-agent"),
  });
  const res = NextResponse.json({ success: true });
  res.cookies.set(COOKIE_EQUIPO, equipo, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 365 });
  return res;
}

/** Quiénes están en línea y qué hacen (solo administradores). */
export async function GET() {
  const a = await autorizarAdmin();
  if ("res" in a) return a.res;
  return NextResponse.json({ success: true, usuarios: await usuariosEnLinea() });
}
