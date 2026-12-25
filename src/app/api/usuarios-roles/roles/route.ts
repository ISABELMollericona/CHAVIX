import { NextResponse } from "next/server";
import { asc, sql } from "drizzle-orm";
import { db } from "@/db";
import { roles, usuarios, rolPermiso } from "@/db/schema";
import { autorizar } from "@/lib/auth/guard";
import { fmtFecha } from "@/lib/nucleo/http";

export async function GET() {
  const a = await autorizar("usuariosyroles", "ver");
  if ("res" in a) return a.res;
  const filas = await db.select({
    id: roles.id, nombre: roles.nombre, descripcion: roles.descripcion, estado: roles.estado, created_at: roles.createdAt,
    // "roles"."id" va calificado: ${roles.id} se emite como "id" y la subconsulta lo resolvería contra usuarios.id.
    usuarios_count: sql<number>`(select count(*)::int from ${usuarios} where ${usuarios.idRol} = ${roles}."id")`,
    permisos_count: sql<number>`(select count(*)::int from ${rolPermiso} where ${rolPermiso.idRol} = ${roles}."id" and ${rolPermiso.activo} = 1)`,
  }).from(roles).orderBy(asc(roles.id));
  return NextResponse.json(filas.map((r) => ({ ...r, estado: r.estado ?? 1, created_at: fmtFecha(r.created_at, false) })));
}
