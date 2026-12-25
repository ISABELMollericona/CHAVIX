import { cache } from "react";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { usuarios, roles, permisos, modulos, rolPermiso } from "@/db/schema";
import { leerSesion } from "./session";

export type UsuarioActual = {
  id: number;
  nombre: string;
  apellidos: string | null;
  email: string;
  idRol: number | null;
  rolNombre: string | null;
  rolEstado: number;
  esAdmin: boolean;
};

/** Usuario autenticado, releído de la BD en cada petición (un usuario desactivado pierde el acceso al instante). */
export const getUsuarioActual = cache(async (): Promise<UsuarioActual | null> => {
  const s = await leerSesion();
  if (!s) return null;
  const [u] = await db
    .select({
      id: usuarios.id, nombre: usuarios.nombre, apellidos: usuarios.apellidos, email: usuarios.email,
      estado: usuarios.estado, idRol: usuarios.idRol,
      rolNombre: roles.nombre, rolEstado: roles.estado, rolAdmin: roles.esAdmin,
    })
    .from(usuarios)
    .leftJoin(roles, eq(roles.id, usuarios.idRol))
    .where(eq(usuarios.id, s.uid))
    .limit(1);
  if (!u || u.estado === 0) return null;
  return {
    id: u.id, nombre: u.nombre, apellidos: u.apellidos, email: u.email,
    idRol: u.idRol, rolNombre: u.rolNombre ?? null, rolEstado: u.rolEstado ?? 1,
    esAdmin: !!u.rolAdmin,
  };
});

/** Todos los permisos "slug:accion" vigentes del rol (módulo activo + permiso activo). */
export async function permisosDeRol(idRol: number | null): Promise<Set<string>> {
  if (idRol == null) return new Set();
  const filas = await db
    .select({ slug: modulos.slug, accion: permisos.accion })
    .from(rolPermiso)
    .innerJoin(permisos, eq(permisos.id, rolPermiso.idPermiso))
    .innerJoin(modulos, eq(modulos.id, permisos.idModulo))
    .where(and(eq(rolPermiso.idRol, idRol), eq(rolPermiso.activo, 1), eq(permisos.estado, 1), eq(modulos.estado, 1)));
  return new Set(filas.map((f) => `${f.slug}:${f.accion}`));
}

/** Equivale a User::tienePermiso(): el administrador pasa siempre; un rol inactivo nunca. */
export const getPermisos = cache(async (): Promise<{ usuario: UsuarioActual | null; can: (slug: string, accion?: string) => boolean }> => {
  const usuario = await getUsuarioActual();
  if (!usuario) return { usuario: null, can: () => false };
  if (usuario.esAdmin) return { usuario, can: () => true };
  if (usuario.rolEstado !== 1) return { usuario, can: () => false };
  const set = await permisosDeRol(usuario.idRol);
  return { usuario, can: (slug, accion = "ver") => set.has(`${slug}:${accion}`) };
});
