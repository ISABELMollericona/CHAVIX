import { cache } from "react";
import { cookies } from "next/headers";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { sucursales, sucursalUsuario } from "@/db/schema";
import { getUsuarioActual } from "@/lib/auth/usuario";
import { PRINCIPAL, multisucursalHabilitado } from "./sucursales-modo";
import { modoAcceso } from "./sucursales";

/**
 * Sucursales a las que el usuario tiene acceso y la que está usando (selector: cookie).
 * Con el modo apagado devuelve lista vacía y la principal.
 */
export const sucursalesDelUsuario = cache(async () => {
  const nada = { lista: [] as { id: number; nombre: string; tipo: string; codigo_sin: number | null }[], actual: PRINCIPAL };
  if (!(await multisucursalHabilitado())) return nada;
  const u = await getUsuarioActual();
  if (!u) return nada;
  const activas = await db.select().from(sucursales).where(eq(sucursales.estado, 1)).orderBy(asc(sucursales.id));
  const mias = await db.select().from(sucursalUsuario).where(and(eq(sucursalUsuario.usuarioId, u.id), eq(sucursalUsuario.activo, true)));
  const todas = u.esAdmin || (await modoAcceso()) === "libre";
  const lista = activas.filter((s) => todas || mias.some((m) => m.sucursalId === s.id))
    .map((s) => ({ id: s.id, nombre: s.nombre, tipo: s.tipo ?? "SUCURSAL", codigo_sin: s.codigoSin }));
  const permitida = (id: unknown) => lista.some((s) => s.id === id);
  const elegida = Number((await cookies()).get("chavix_sucursal")?.value);
  const predeterminada = mias.find((m) => m.predeterminada)?.sucursalId;
  const actual = permitida(elegida) ? elegida : permitida(predeterminada) ? predeterminada! : (lista[0]?.id ?? PRINCIPAL);
  return { lista, actual };
});

/** Sucursal en la que opera la petición. */
export const sucursalActiva = async (): Promise<number> => (await sucursalesDelUsuario()).actual;
