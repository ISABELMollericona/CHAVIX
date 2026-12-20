import { headers } from "next/headers";
import { getPermisos } from "@/lib/auth/usuario";
import { multisucursalHabilitado } from "./sucursales-modo";
import type { CtxPlantilla } from "./plantilla";

/** Contexto de evaluación (permisos del usuario, modo multisucursal, ruta actual) para las plantillas del layout. */
export async function contextoPlantilla(extra: Partial<CtxPlantilla> = {}): Promise<CtxPlantilla & { nombre: string }> {
  const { usuario, can } = await getPermisos();
  const multi = await multisucursalHabilitado();
  const h = await headers();
  return {
    P: (s, a) => can(s, a), MULTI: multi,
    SUC: (a) => !!usuario && (usuario.esAdmin || can("sucursales", a)),
    pathname: h.get("x-pathname") ?? "",
    nombre: usuario?.nombre ?? "Invitado",
    ...extra,
  };
}
