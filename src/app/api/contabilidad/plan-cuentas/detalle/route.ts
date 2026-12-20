import { sql } from "drizzle-orm";
import { db } from "@/db";
import { conAcceso, json } from "@/lib/finanzas/http";

export const GET = () => conAcceso("contabilidad_plancuentas|contabilidad_librodiario|contabilidad_libromayor", "ver", async () => {
  const r = await db.execute(sql`SELECT id, codigo, nombre, tipo, naturaleza FROM plan_cuentas WHERE es_detalle = true AND estado = 'ACTIVO' ORDER BY codigo`);
  return json({ success: true, cuentas: r.rows });
});
