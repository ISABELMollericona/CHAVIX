import { Pool } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import * as schema from "./schema";

/**
 * Conexión por WebSocket (Pool) para operaciones con transacción interactiva
 * (SELECT ... FOR UPDATE + varios UPDATE). El driver neon-http de src/db/index.ts
 * no soporta transacciones interactivas.
 */
let pool: Pool | null = null;
function getPool() {
  if (!pool) pool = new Pool({ connectionString: process.env.DATABASE_URL! });
  return pool;
}
export function dbTx() {
  return drizzle(getPool(), { schema });
}
export type Tx = Parameters<Parameters<ReturnType<typeof dbTx>["transaction"]>[0]>[0];
