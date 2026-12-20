import { NextResponse } from "next/server";
import { getPermisos, type UsuarioActual } from "./usuario";

const TEXTOS: Record<string, string> = {
  ventas_facturacion: "Facturación", inventario_ingresos: "Ingresos al Inventario", inventario_salidas: "Salidas del Inventario",
  inventario_movimientos: "Movimientos de Inventario", catalogo_productos: "Catálogo de Productos",
  catalogo_categorias: "Categorías de Productos", catalogo_marcas: "Marcas de Productos", usuariosyroles: "Usuarios y Roles",
};

export type Autorizado = { usuario: UsuarioActual; can: (slug: string, accion?: string) => boolean };

/**
 * Equivalente a ValidarPermiso::autorizarPermiso() + middleware `permiso:`.
 * Acepta varios slugs separados por "|" (basta uno). Devuelve { ok } o { res } con la respuesta de error.
 */
export async function autorizar(modulo: string, accion = "ver"): Promise<{ ok: Autorizado } | { res: NextResponse }> {
  const { usuario, can } = await getPermisos();
  if (!usuario) {
    return { res: NextResponse.json({ success: false, error: "No autenticado", codigo: "NOT_AUTHENTICATED" }, { status: 401 }) };
  }
  const slugs = modulo.split("|").map((s) => s.trim()).filter(Boolean);
  if (!slugs.some((s) => can(s, accion))) {
    const mt = TEXTOS[slugs[0]] ?? slugs[0].replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
    return {
      res: NextResponse.json({
        success: false, message: `No tienes permiso para ${accion} en ${mt}`, error: "Permiso denegado",
        code: "PERMISSION_DENIED", codigo: "PERMISO_DENEGADO",
        details: { usuario: usuario.nombre, rol: usuario.rolNombre, modulo_requerido: mt, accion_requerida: accion },
      }, { status: 403 }),
    };
  }
  return { ok: { usuario, can } };
}

/** Equivalente al middleware `solo.admin`. */
export async function autorizarAdmin(): Promise<{ ok: Autorizado } | { res: NextResponse }> {
  const { usuario, can } = await getPermisos();
  if (!usuario) {
    return { res: NextResponse.json({ success: false, message: "No autenticado.", codigo: "NOT_AUTHENTICATED" }, { status: 401 }) };
  }
  if (!usuario.esAdmin) {
    return { res: NextResponse.json({ success: false, message: "Esta función es solo para administradores.", codigo: "SOLO_ADMIN" }, { status: 403 }) };
  }
  return { ok: { usuario, can } };
}

export async function autenticado(): Promise<{ ok: Autorizado } | { res: NextResponse }> {
  const { usuario, can } = await getPermisos();
  if (!usuario) {
    return { res: NextResponse.json({ success: false, error: "No autenticado", codigo: "NOT_AUTHENTICATED" }, { status: 401 }) };
  }
  return { ok: { usuario, can } };
}
