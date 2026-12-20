import { sql } from "drizzle-orm";
import { db } from "@/db";
import { conAcceso, json, q, r2 } from "@/lib/finanzas/http";

const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
export const GET = (req: Request) => conAcceso("finanzas", "ver", async () => {
  const dias = Number(q(req).get("dias") ?? 90) || 90;
  const s = async (query: ReturnType<typeof sql>) => Number(((await db.execute(query)).rows[0] as { s: string }).s);
  let saldo = (await s(sql`SELECT COALESCE(SUM(total),0) AS s FROM facturas`)) - (await s(sql`SELECT COALESCE(SUM(total_pagar),0) AS s FROM compras WHERE estado='ACTIVO'`));
  const ing = (await s(sql`SELECT COALESCE(SUM(total),0) AS s FROM facturas WHERE estado='EMITIDA' AND fecha >= now() - interval '30 days'`)) / 30;
  const egr = (await s(sql`SELECT COALESCE(SUM(total_pagar),0) AS s FROM compras WHERE estado='ACTIVO' AND fecha_factura >= now() - interval '30 days'`)) / 30;
  const proyecciones = [];
  for (let i = 0; i < dias; i++) {
    const d = new Date(); d.setDate(d.getDate() + i);
    const final = saldo + (ing - egr) * (i + 1);
    proyecciones.push({ fecha: d.toISOString().slice(0, 10), dia_semana: DIAS[d.getDay()], saldo_inicial: r2(saldo), ingresos_operacionales: r2(ing),
      egresos_operacionales: r2(egr), saldo_final: r2(final), proyectado: true });
    saldo = final;
  }
  return json({ proyecciones });
});
