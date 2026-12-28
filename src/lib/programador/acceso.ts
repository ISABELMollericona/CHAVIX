import { createHash, timingSafeEqual } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { usuarios } from "@/db/schema";
import { getUsuarioActual, type UsuarioActual } from "@/lib/auth/usuario";
import { secretoSesion } from "@/lib/auth/secreto";

// Zona exclusiva del programador (dueño del sistema). NO basta con ser administrador: hacen falta
// PROGRAMADOR_USUARIO y PROGRAMADOR_CLAVE en las variables del servidor. Sin ellas nadie entra.

export const COOKIE_PROGRAMADOR = "chavix_programador";
export const MINUTOS = 30;
export const LARGO_MINIMO = 12;

function configuracion() {
  const usuario = (process.env.PROGRAMADOR_USUARIO ?? "").trim().toLowerCase();
  const clave = process.env.PROGRAMADOR_CLAVE ?? "";
  const sesion = secretoSesion();
  return usuario && clave.length >= LARGO_MINIMO && sesion ? { usuario, clave, sesion } : null;
}

/** El usuario con sesión, solo si es el dueño configurado (por correo o nombre de usuario). */
export async function duenoActual(): Promise<UsuarioActual | null> {
  const cfg = configuracion();
  if (!cfg) return null;
  const u = await getUsuarioActual();
  if (!u) return null;
  const [fila] = await db.select({ username: usuarios.username, email: usuarios.email }).from(usuarios).where(eq(usuarios.id, u.id)).limit(1);
  return fila && [fila.email, fila.username].some((v) => v?.trim().toLowerCase() === cfg.usuario) ? u : null;
}

const huella = (t: string) => createHash("sha256").update(t).digest();
// La firma depende de la clave: al cambiarla, los accesos abiertos dejan de valer.
const firma = (cfg: { clave: string; sesion: string }) => huella(`${cfg.sesion}\u0000${cfg.clave}`);

export function claveCorrecta(intento: string) {
  const cfg = configuracion();
  return !!cfg && timingSafeEqual(huella(intento), huella(cfg.clave));
}

export async function crearPase(uid: number) {
  const cfg = configuracion()!;
  return new SignJWT({ uid }).setProtectedHeader({ alg: "HS256" }).setExpirationTime(`${MINUTOS}m`).sign(firma(cfg));
}

export async function tienePase(uid: number) {
  const cfg = configuracion();
  const token = (await cookies()).get(COOKIE_PROGRAMADOR)?.value;
  if (!cfg || !token) return false;
  try {
    const { payload } = await jwtVerify(token, firma(cfg), { algorithms: ["HS256"] });
    return payload.uid === uid;
  } catch {
    return false;
  }
}

// Para quien no es el dueño la zona "no existe".
export const noExiste = () => NextResponse.json({ success: false, message: "No encontrado." }, { status: 404 });

/** Los POST solo se aceptan desde las propias páginas del sistema. */
export function mismoOrigen(req: Request) {
  const origen = req.headers.get("origin");
  if (!origen) return true;
  try { return new URL(origen).host === req.headers.get("host"); } catch { return false; }
}
