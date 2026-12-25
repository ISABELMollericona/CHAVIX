import { eq } from "drizzle-orm";
import { db } from "@/db";
import { configuraciones } from "@/db/schema";

export async function obtenerConfig(clave: string, def: string | null = null) {
  const [c] = await db.select({ v: configuraciones.valor }).from(configuraciones).where(eq(configuraciones.clave, clave));
  return c ? c.v : def;
}

/** No borra: la fila queda inactiva y con otra clave, así ninguna lectura por clave la encuentra y la clave puede volver a crearse. */
export async function inactivarConfig(id: number, clave: string) {
  await db.update(configuraciones).set({ activo: false, clave: `inactiva:${id}:${clave}`.slice(0, 100), updatedAt: new Date() }).where(eq(configuraciones.id, id));
}

/** Configuracion::establecer(): upsert por clave. */
export async function establecerConfig(clave: string, valor: string, tipo?: string | null, grupo?: string | null, descripcion?: string | null) {
  const set: Partial<typeof configuraciones.$inferInsert> = { valor, updatedAt: new Date() };
  if (tipo != null) set.tipo = tipo;
  if (grupo != null) set.grupo = grupo;
  if (descripcion != null) set.descripcion = descripcion;
  const [r] = await db.insert(configuraciones).values({ clave, valor, tipo: tipo ?? "texto", grupo: grupo ?? "general", descripcion: descripcion ?? null })
    .onConflictDoUpdate({ target: configuraciones.clave, set }).returning();
  return r;
}
