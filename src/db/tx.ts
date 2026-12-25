import { Pool } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import * as schema from "./schema";

/**
 * Conexión por WebSocket (Pool) para operaciones con transacción interactiva
 * (SELECT ... FOR UPDATE + varios UPDATE). El driver neon-http de src/db/index.ts
 * no soporta transacciones interactivas.
 */
// En globalThis para que la recarga en caliente (dev) no deje un Pool nuevo por cada recompilación.
const g = globalThis as unknown as { __chavixPool?: Pool };
function getPool() {
  if (!g.__chavixPool) g.__chavixPool = new Pool({ connectionString: process.env.DATABASE_URL!, max: 5, idleTimeoutMillis: 30_000 });
  return g.__chavixPool;
}
export function dbTx() {
  return drizzle(getPool(), { schema });
}
export type Tx = Parameters<Parameters<ReturnType<typeof dbTx>["transaction"]>[0]>[0];
