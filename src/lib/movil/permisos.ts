import { eq } from "drizzle-orm";
import { db } from "@/db";
import { usuarios, roles } from "@/db/schema";
import { permisosDeRol } from "@/lib/auth/usuario";

export type UsuarioMovil = { id: number; nombre: string; apellidos: string | null; email: string; idRol: number | null; rolNombre: string | null; esAdmin: boolean; estado: number };

/** Usuario + función `can` (admin pasa siempre; rol inactivo nunca), igual que User::tienePermiso(). */
export async function getPermisosDeUsuario(id: number) {
  const [u] = await db.select({ id: usuarios.id, nombre: usuarios.nombre, apellidos: usuarios.apellidos, email: usuarios.email, idRol: usuarios.idRol, estado: usuarios.estado,
    rolNombre: roles.nombre, rolEstado: roles.estado, esAdmin: roles.esAdmin }).from(usuarios).leftJoin(roles, eq(roles.id, usuarios.idRol)).where(eq(usuarios.id, id)).limit(1);
  if (!u) return null;
  const usuario: UsuarioMovil = { id: u.id, nombre: u.nombre, apellidos: u.apellidos, email: u.email, idRol: u.idRol, rolNombre: u.rolNombre ?? null, esAdmin: !!u.esAdmin, estado: u.estado };
  if (usuario.esAdmin) return { usuario, can: (_s: string, _a?: string) => true };
  if ((u.rolEstado ?? 1) !== 1) return { usuario, can: (_s: string, _a?: string) => false };
  const set = await permisosDeRol(u.idRol);
  return { usuario, can: (s: string, a = "ver") => set.has(`${s}:${a}`) };
}
