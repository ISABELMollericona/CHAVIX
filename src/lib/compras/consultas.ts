import { and, desc, eq, gte, lte, sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { compras } from "@/db/schema";

export function filtros(sp: URLSearchParams, soloActivas: boolean) {
  const w: SQL[] = [];
  if (soloActivas) w.push(eq(compras.estado, "ACTIVO"));
  if (sp.get("fecha_inicio")) w.push(gte(compras.fechaFactura, sp.get("fecha_inicio")!));
  if (sp.get("fecha_fin")) w.push(lte(compras.fechaFactura, sp.get("fecha_fin")!));
  const e = sp.get("estado_envio");
  if (e && e !== "Todos") w.push(eq(compras.estadoEnvio, e));
  return and(...w);
}
export const listar = (sp: URLSearchParams, soloActivas: boolean) =>
  db.select().from(compras).where(filtros(sp, soloActivas)).orderBy(sql`${compras.fechaFactura} desc nulls last`, desc(compras.id));
export const suma = (rows: Record<string, unknown>[], k: string) => rows.reduce((s, r) => s + Number(r[k] ?? 0), 0);
export const snake = (c: Record<string, unknown>) => Object.fromEntries(Object.entries(c).map(([k, v]) => [k.replace(/[A-Z]/g, (m) => "_" + m.toLowerCase()), v]));
void sql;
