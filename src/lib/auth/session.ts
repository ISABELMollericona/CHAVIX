import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { secretoSesion } from "./secreto";

export const COOKIE_SESION = "chavix_session";
const DURACION_NORMAL = 60 * 60 * 8; // 8 h
const DURACION_RECORDAR = 60 * 60 * 24 * 30; // 30 días ("Recordarme")

export type PayloadSesion = { uid: number; rol: number | null; nombre: string };

function clave() {
  const s = secretoSesion();
  if (!s) throw new Error("Falta DATABASE_URL (o AUTH_SECRET)");
  return new TextEncoder().encode(s);
}

export async function firmarSesion(p: PayloadSesion, recordar = false) {
  const seg = recordar ? DURACION_RECORDAR : DURACION_NORMAL;
  const token = await new SignJWT({ ...p })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${seg}s`)
    .sign(clave());
  return { token, maxAge: seg };
}

export async function verificarSesion(token?: string | null): Promise<PayloadSesion | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, clave(), { algorithms: ["HS256"] });
    if (typeof payload.uid !== "number") return null;
    return { uid: payload.uid, rol: (payload.rol as number | null) ?? null, nombre: String(payload.nombre ?? "") };
  } catch {
    return null;
  }
}

export const opcionesCookie = (maxAge: number) => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge,
});

/** Lee la sesión de la cookie de la petición actual (páginas y route handlers). */
export async function leerSesion() {
  const jar = await cookies();
  return verificarSesion(jar.get(COOKIE_SESION)?.value);
}
