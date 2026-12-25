import { NextResponse } from "next/server";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { roles, usuarios, rolPermiso, modulos, permisos } from "@/db/schema";
import { autorizar } from "@/lib/auth/guard";
import { armar } from "@/lib/nucleo/catalogo-permisos";
import { Politica } from "@/lib/nucleo/politica";
import { multisucursalHabilitado } from "@/lib/nucleo/sucursales-modo";

export async function GET(_req: Request, ctx: { params: Promise<{ idRol: string }> }) {
  const a = await autorizar("usuariosyroles", "ver");
  if ("res" in a) return a.res;
  const idRol = Number((await ctx.params).idRol);
  const [rol] = await db.select().from(roles).where(eq(roles.id, idRol));
  if (!rol) return NextResponse.json({ message: "Rol no encontrado." }, { status: 404 });
  const pol = new Politica(a.ok.usuario);

  const asignados = (await db.select({ id: rolPermiso.idPermiso }).from(rolPermiso).where(and(eq(rolPermiso.idRol, idRol), eq(rolPermiso.activo, 1)))).map((x) => x.id);
  const mods = await db.select().from(modulos).where(eq(modulos.estado, 1)).orderBy(asc(modulos.orden));
  const perms = mods.length ? await db.select().from(permisos).where(and(eq(permisos.estado, 1), inArray(permisos.idModulo, mods.map((m) => m.id)))).orderBy(asc(permisos.id)) : [];
  const asig = new Set(asignados);
  const lista = mods.map((m) => ({
    id: m.id, nombre: m.nombre, slug: m.slug, icono: m.icono, grupo: m.grupo,
    acciones: perms.filter((p) => p.idModulo === m.id).map((p) => ({ accion: p.accion, id_permiso: p.id, activo: asig.has(p.id) })),
  }));
  const grupos: Record<string, typeof lista> = {};
  for (const m of lista) (grupos[m.grupo ?? ""] ??= []).push(m);

  const vista = await armar(asignados, await pol.permisosDelOperador(), pol.esAdmin, await multisucursalHabilitado());
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(usuarios).where(eq(usuarios.idRol, idRol));

  return NextResponse.json({
    rol: { id: rol.id, nombre: rol.nombre, estado: rol.estado ?? 1, es_admin: rol.esAdmin, usuarios_count: n, editable: await pol.puedeEditarRol(rol) },
    operador: { es_admin: pol.esAdmin },
    categorias: vista.categorias, acciones_pendientes: vista.acciones_pendientes, grupos,
    total_permisos: lista.reduce((s, m) => s + m.acciones.length, 0),
  });
}
