import { NextResponse } from "next/server";
import { neon } from "@neondatabase/serverless";
import bcrypt from "bcryptjs";
import "@/db"; // reintentos de conexión de Neon

function volver(req: Request, ruta: string, error?: string) {
  const u = new URL(ruta, req.url);
  if (error) u.searchParams.set("error", error);
  return NextResponse.redirect(u, 303);
}

/** Crea el primer administrador. Con un solo usuario ya registrado no hace nada. */
export async function POST(req: Request) {
  const f = await req.formData();
  const nombre = String(f.get("nombre") ?? "").trim();
  const email = String(f.get("email") ?? "").trim().toLowerCase();
  const password = String(f.get("password") ?? "");
  if (!nombre || nombre.length > 100 || email.length > 100 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return volver(req, "/primer-usuario", "Escribe tu nombre y un correo válido.");
  }
  if (password.length < 8) return volver(req, "/primer-usuario", "La contraseña necesita 8 caracteres o más.");
  if (password !== String(f.get("repetir") ?? "")) return volver(req, "/primer-usuario", "Las contraseñas no son iguales.");

  const sql = neon(process.env.DATABASE_URL!);
  const hash = await bcrypt.hash(password, 10);
  // El candado evita que dos envíos a la vez creen dos administradores.
  await sql.transaction([
    sql.query(`SELECT pg_advisory_xact_lock(724001)`),
    sql.query(
      `INSERT INTO usuarios (nombre, email, username, password, id_rol, estado)
       SELECT $1, $2, $2, $3, (SELECT id FROM roles WHERE es_admin AND estado = 1 ORDER BY id LIMIT 1), 1
       WHERE NOT EXISTS (SELECT 1 FROM usuarios)`,
      [nombre, email, hash],
    ),
  ]);
  return volver(req, "/login");
}
