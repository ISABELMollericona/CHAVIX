import { getPermisos } from "@/lib/auth/usuario";
import { sucursalActiva } from "@/lib/nucleo/sucursal-activa";

/**
 * Adaptador del módulo Inventario sobre el Núcleo (src/lib/auth). Mismo comportamiento que
 * ValidarPermiso::autorizarPermiso(): admin pasa siempre; "a|b" = basta uno.
 * sucursalId: la sucursal operativa; la del selector (1 con multisucursal apagado).
 */
export type UsuarioSesion = { id: number; nombre: string; esAdmin: boolean; sucursalId: number; can: (slug: string, accion?: string) => boolean };

export class HttpError extends Error { constructor(public status: number, message: string, public extra?: object) { super(message); } }

export async function usuarioActual(): Promise<UsuarioSesion | null> {
  const { usuario, can } = await getPermisos();
  if (!usuario) return null;
  return { id: usuario.id, nombre: [usuario.nombre, usuario.apellidos].filter(Boolean).join(" "), esAdmin: usuario.esAdmin, sucursalId: await sucursalActiva(), can };
}

export async function requerir(modulo: string, accion: string): Promise<UsuarioSesion> {
  const u = await usuarioActual();
  if (!u) throw new HttpError(401, "No autenticado", { codigo: "NOT_AUTHENTICATED" });
  if (!modulo.split("|").some((m) => u.can(m.trim(), accion)))
    throw new HttpError(403, `No tienes permiso para ${accion} en ${modulo.split("|")[0].replace(/_/g, " ")}`, { error: "Permiso denegado", codigo: "PERMISO_DENEGADO" });
  return u;
}
