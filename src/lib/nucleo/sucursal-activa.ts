import { cache } from "react";
import { cookies } from "next/headers";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { sucursales, sucursalUsuario } from "@/db/schema";
import { getUsuarioActual } from "@/lib/auth/usuario";
import { PRINCIPAL, multisucursalHabilitado } from "./sucursales-modo";
import { modoAcceso } from "./sucursales";

/**
 * Sucursal en la que opera la petición: la elegida en el selector (cookie), si el usuario tiene acceso.
 * Con el modo apagado, o con "todas" seleccionada, las operaciones van a la sucursal predeterminada.
 */
export const sucursalActiva = cache(async (): Promise<number> => {
  if (!(await multisucursalHabilitado())) return PRINCIPAL;
  const u = await getUsuarioActual();
  if (!u) return PRINCIPAL;
  const activas = await db.select({ id: sucursales.id }).from(sucursales).where(eq(sucursales.estado, 1)).orderBy(asc(sucursales.id));
  const mias = await db.select().from(sucursalUsuario).where(and(eq(sucursalUsuario.usuarioId, u.id), eq(sucursalUsuario.activo, true)));
  const todas = u.esAdmin || (await modoAcceso()) === "libre";
  const permitidas = activas.map((s) => s.id).filter((id) => todas || mias.some((m) => m.sucursalId === id));
  const elegida = Number((await cookies()).get("chavix_sucursal")?.value);
  if (permitidas.includes(elegida)) return elegida;
  const predeterminada = mias.find((m) => m.predeterminada)?.sucursalId;
  if (predeterminada && permitidas.includes(predeterminada)) return predeterminada;
  return permitidas[0] ?? PRINCIPAL;
});
