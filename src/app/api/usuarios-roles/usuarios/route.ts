import { NextResponse } from "next/server";
import { and, desc, eq, ilike, or, sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { usuarios, roles } from "@/db/schema";
import { autorizar } from "@/lib/auth/guard";
import { fmtFecha } from "@/lib/nucleo/http";

export async function GET(req: Request) {
  const a = await autorizar("usuariosyroles", "ver");
  if ("res" in a) return a.res;
  const sp = new URL(req.url).searchParams;

  const w: (SQL | undefined)[] = [];
  const b = sp.get("buscar");
  if (b) {
    const l = `%${b}%`;
    w.push(or(ilike(usuarios.nombre, l), ilike(usuarios.apellidos, l), ilike(usuarios.ci, l), ilike(usuarios.email, l), ilike(usuarios.username, l),
      // Nombre completo, tal como se ve en la tabla.
      sql`concat_ws(' ', ${usuarios.nombre}, ${usuarios.apellidos}) ilike ${l}`));
  }
  if (sp.get("id_rol")) w.push(eq(usuarios.idRol, Number(sp.get("id_rol"))));
  if (sp.get("estado") !== null && sp.get("estado") !== "") w.push(eq(usuarios.estado, Number(sp.get("estado"))));
  const where = w.length ? and(...w) : undefined;

  const base = db.select({
    id: usuarios.id, nombre: usuarios.nombre, apellidos: usuarios.apellidos, ci: usuarios.ci, username: usuarios.username,
    email: usuarios.email, telefono: usuarios.telefono, id_rol: usuarios.idRol, rol_nombre: roles.nombre,
    estado: usuarios.estado, created_at: usuarios.createdAt,
  }).from(usuarios).leftJoin(roles, eq(roles.id, usuarios.idRol)).where(where).orderBy(desc(usuarios.id));

  const mapear = (u: Awaited<typeof base>[number]) => ({ ...u, rol_nombre: u.rol_nombre ?? "Sin rol", estado: u.estado ?? 1, created_at: fmtFecha(u.created_at) });

  // Paginado solo si se pide página; sin ella se devuelve el array completo (lo consumen selects de otros módulos).
  if (sp.get("page") || sp.get("per_page")) {
    const per = Math.min(Math.max(Number(sp.get("per_page") ?? 10) || 10, 1), 100);
    const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(usuarios).where(where);
    // Si la página pedida ya no existe (p. ej. se inactivó su último usuario), se devuelve la última.
    const page = Math.min(Math.max(Number(sp.get("page") ?? 1) || 1, 1), Math.max(Math.ceil(n / per), 1));
    const filas = await base.limit(per).offset((page - 1) * per);
    return NextResponse.json({
      data: filas.map(mapear), current_page: page, last_page: Math.max(Math.ceil(n / per), 1), per_page: per, total: n,
      from: filas.length ? (page - 1) * per + 1 : null, to: filas.length ? (page - 1) * per + filas.length : null,
    });
  }
  return NextResponse.json((await base).map(mapear));
}
