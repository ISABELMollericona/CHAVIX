import { NextResponse } from "next/server";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { permisos, rolPermiso, roles, usuarios } from "@/db/schema";
import type { UsuarioActual } from "@/lib/auth/usuario";

export const NOMBRES_ADMIN_RESERVADOS = ["administrador del sistema", "administrador", "super administrador", "admin"];
export const esNombreAdminReservado = (n?: string | null) => NOMBRES_ADMIN_RESERVADOS.includes((n ?? "").trim().toLowerCase());

type Rol = typeof roles.$inferSelect;

/** IDs de permisos activos de un rol. */
export async function permisosActivosDeRol(idRol: number): Promise<number[]> {
  const f = await db.select({ id: permisos.id }).from(rolPermiso)
    .innerJoin(permisos, eq(permisos.id, rolPermiso.idPermiso))
    .where(and(eq(rolPermiso.idRol, idRol), eq(rolPermiso.activo, 1), eq(permisos.estado, 1)));
  return f.map((x) => x.id);
}

/** Política de privilegios (UsuariosRolesController): nadie otorga ni toca lo que no posee. */
export class Politica {
  private cache?: number[];
  constructor(public operador: UsuarioActual) {}

  get esAdmin() { return this.operador.esAdmin; }

  async permisosDelOperador(): Promise<number[]> {
    if (this.cache) return this.cache;
    if (this.esAdmin) {
      this.cache = (await db.select({ id: permisos.id }).from(permisos).where(eq(permisos.estado, 1))).map((x) => x.id);
    } else if (this.operador.idRol == null || this.operador.rolEstado !== 1) {
      this.cache = [];
    } else {
      this.cache = await permisosActivosDeRol(this.operador.idRol);
    }
    return this.cache;
  }

  async rolAsignable(rol: Rol): Promise<boolean> {
    if (this.esAdmin) return true;
    if (rol.esAdmin) return false;
    const del = new Set(await this.permisosDelOperador());
    return (await permisosActivosDeRol(rol.id)).every((p) => del.has(p));
  }

  async puedeEditarRol(rol: Rol): Promise<boolean> {
    if (this.esAdmin) return true;
    if (rol.id === this.operador.idRol) return false;
    return this.rolAsignable(rol);
  }

  async puedeGestionarUsuario(objetivo: { idRol: number | null }): Promise<boolean> {
    if (this.esAdmin) return true;
    if (objetivo.idRol == null) return true;
    const [rol] = await db.select().from(roles).where(eq(roles.id, objetivo.idRol));
    return rol ? this.rolAsignable(rol) : true;
  }

  /** ¿Es este usuario el último administrador activo? */
  async esUltimoAdminActivo(objetivo: { idRol: number | null; estado: number }): Promise<boolean> {
    if (objetivo.estado !== 1 || objetivo.idRol == null) return false;
    const [rol] = await db.select().from(roles).where(eq(roles.id, objetivo.idRol));
    if (!rol?.esAdmin) return false;
    const admins = await db.select({ id: roles.id }).from(roles).where(eq(roles.esAdmin, true));
    if (!admins.length) return false;
    const activos = await db.select({ id: usuarios.id }).from(usuarios)
      .where(and(eq(usuarios.estado, 1), inArray(usuarios.idRol, admins.map((a) => a.id))));
    return activos.length <= 1;
  }
}

export function denegarGestion(mensaje: string, operadorId?: number) {
  console.warn("Intento de gestión de privilegios denegado:", mensaje, { usuario_id: operadorId });
  return NextResponse.json({ ok: false, success: false, message: mensaje, codigo: "PRIVILEGIOS_INSUFICIENTES" }, { status: 403 });
}
