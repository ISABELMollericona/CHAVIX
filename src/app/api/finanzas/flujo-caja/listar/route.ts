import { sql } from "drizzle-orm";
import { db } from "@/db";
import { conAcceso, json, q, inicioMes, sumaMeses, r2 } from "@/lib/finanzas/http";

export const GET = (req: Request) => conAcceso("finanzas", "ver", async () => {
  const p = q(req); const tipo = p.get("tipo");
  const r = await db.execute(sql`SELECT *, to_char(fecha,'YYYY-MM-DD') AS fecha FROM flujo_caja WHERE fecha BETWEEN ${p.get("fecha_desde") || inicioMes()} AND ${p.get("fecha_hasta") || sumaMeses(3)}
    ${tipo === "realizado" ? sql`AND proyectado = false` : tipo === "proyectado" ? sql`AND proyectado = true` : sql``} ORDER BY fecha`);
  const f = r.rows as Record<string, string>[];
  const ti = f.reduce((s, x) => s + Number(x.ingresos_operacionales), 0), te = f.reduce((s, x) => s + Number(x.egresos_operacionales), 0);
  return json({ flujos: f, resumen: { total_ingresos: r2(ti), total_egresos: r2(te), neto: r2(ti - te), saldo_final: r2(f.length ? f[f.length - 1].saldo_final : 0) } });
});
