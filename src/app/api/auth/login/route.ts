import { NextResponse, after } from "next/server";
import { eq, or, sql } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { db } from "@/db";
import { usuarios } from "@/db/schema";
import { COOKIE_SESION, firmarSesion, opcionesCookie } from "@/lib/auth/session";
import { auditar } from "@/lib/nucleo/auditar";
import { obtenerConfiguracionCompleta } from "@/lib/siat/credenciales";
import { estaFueraDeLinea } from "@/lib/siat/modo-emision";

// Límite de intentos: 5 por minuto por usuario+IP (en memoria por instancia; en Vercel es por lambda).
const intentos = new Map<string, { n: number; hasta: number }>();

function volver(req: Request, error?: string) {
  const u = new URL("/login", req.url);
  if (error) u.searchParams.set("error", error);
  return NextResponse.redirect(u, 303);
}

export async function POST(req: Request) {
  const f = await req.formData();
  const usuario = String(f.get("usuario") ?? "").trim();
  const password = String(f.get("password") ?? "");
  const recordar = !!f.get("remember");
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const clave = `${usuario.toLowerCase()}|${ip}`;
  const ahora = Date.now();
  const reg = intentos.get(clave);
  if (reg && reg.hasta > ahora && reg.n >= 5) {
    return volver(req, `Demasiados intentos fallidos. Intente de nuevo en ${Math.ceil((reg.hasta - ahora) / 1000)} segundos.`);
  }

  const esEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(usuario);
  const [u] = usuario
    ? await db.select().from(usuarios).where(esEmail ? eq(usuarios.email, usuario) : or(eq(usuarios.nombre, usuario), sql`lower(${usuarios.username}) = ${usuario.toLowerCase()}`)).limit(1)
    : [];
  const ok = !!u && (await bcrypt.compare(password, u.password.replace(/^\$2y\$/, "$2a$")));
  if (!ok) {
    intentos.set(clave, { n: (reg && reg.hasta > ahora ? reg.n : 0) + 1, hasta: ahora + 60_000 });
    return volver(req, "Usuario o contraseña incorrectos.");
  }
  intentos.delete(clave);
  if (u.estado === 0) return volver(req, "Su cuenta está desactivada. Contacte al administrador.");

  const { token, maxAge } = await firmarSesion({ uid: u.id, rol: u.idRol, nombre: u.nombre }, recordar);
  await auditar({ req, idUsuario: u.id, modulo: "auth", tabla: "usuarios", registroId: u.id, operacion: "LOGIN", accion: "LOGIN" });
  const res = NextResponse.redirect(new URL("/modulo/inicio", req.url), 303);
  res.cookies.set(COOKIE_SESION, token, opcionesCookie(maxAge));
  // Como LoginInitializationService: si el CUFD venció se renueva al entrar. Va después de responder para no frenar el login.
  after(async () => {
    try {
      if (await estaFueraDeLinea()) return; // en contingencia el CUFD queda congelado
      await obtenerConfiguracionCompleta(0);
    } catch (e) {
      console.warn("login: no se pudo verificar CUIS/CUFD", e);
    }
  });
  return res;
}
