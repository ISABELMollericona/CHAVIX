import { sql, type SQL } from "drizzle-orm";
import { db } from "@/db";

/** Ejecuta SQL crudo (lectura de tablas de otros módulos: clientes, productos, usuarios, configuraciones). */
export async function q<T = Record<string, any>>(s: SQL): Promise<T[]> {
  const r: any = await db.execute(s);
  return (r?.rows ?? r) as T[];
}
export { sql };
