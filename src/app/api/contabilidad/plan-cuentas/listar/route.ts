import { sql } from "drizzle-orm";
import { db } from "@/db";
import { conAcceso, json, q } from "@/lib/finanzas/http";

export const GET = (req: Request) => conAcceso("contabilidad_plancuentas|contabilidad_librodiario|contabilidad_libromayor", "ver", async () => {
  const p = q(req); const b = p.get("buscar"), tipo = p.get("tipo"), estado = p.get("estado");
  const r = await db.execute(sql`SELECT * FROM plan_cuentas WHERE 1=1
    ${b ? sql`AND (codigo ILIKE ${"%" + b + "%"} OR nombre ILIKE ${"%" + b + "%"})` : sql``}
    ${tipo ? sql`AND tipo = ${tipo}` : sql``} ${estado ? sql`AND estado = ${estado}` : sql``} ORDER BY codigo`);
  return json({ success: true, cuentas: r.rows });
});
