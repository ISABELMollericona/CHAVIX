import { sql } from "drizzle-orm";
import { db } from "@/db";
import { conAcceso, json, q, hoy, inicioMes, r2 } from "@/lib/finanzas/http";
import { CUENTA } from "@/lib/finanzas/cuentas-contables";
import { saldoCuenta } from "@/lib/finanzas/contabilidad";

export const GET = (req: Request) => conAcceso("finanzas", "ver", async () => {
  const p = q(req); const desde = p.get("fecha_desde") || inicioMes(), hasta = p.get("fecha_hasta") || hoy();
  const s = async (query: ReturnType<typeof sql>) => Number(((await db.execute(query)).rows[0] as { s: string }).s);
  const ingresos = await s(sql`SELECT COALESCE(SUM(total),0) AS s FROM facturas WHERE estado='EMITIDA' AND (COALESCE(fecha_emision, fecha) - interval '4 hours')::date BETWEEN ${desde} AND ${hasta}`);
  const egresos = await s(sql`SELECT COALESCE(SUM(total_pagar),0) AS s FROM compras WHERE estado='ACTIVO' AND fecha_factura::date BETWEEN ${desde} AND ${hasta}`);

  const claves: [string, string][] = [[CUENTA.CAJA, "Caja"], [CUENTA.BANCOS, "Bancos"], [CUENTA.CUENTAS_POR_COBRAR, "Cuentas por Cobrar"], [CUENTA.CUENTAS_POR_PAGAR, "Cuentas por Pagar"]];
  const saldos = [];
  for (const [codigo, nombre] of claves) {
    const c = await db.execute(sql`SELECT id, nombre, naturaleza FROM plan_cuentas WHERE codigo = ${codigo}`);
    const cu = c.rows[0] as { id: number; nombre: string; naturaleza: string } | undefined;
    if (!cu) { saldos.push({ codigo, nombre, saldo: 0 }); continue; }
    saldos.push({ codigo, nombre: cu.nombre, saldo: r2((await saldoCuenta(cu.id, cu.naturaleza)).saldo) });
  }
  const fl = await db.execute(sql`SELECT to_char((COALESCE(fecha_emision, fecha) - interval '4 hours')::date,'YYYY-MM-DD') AS dia, SUM(total) AS ingresos FROM facturas WHERE estado='EMITIDA'
    AND (COALESCE(fecha_emision, fecha) - interval '4 hours')::date BETWEEN ${desde} AND ${hasta} GROUP BY 1 ORDER BY 1`);
  const eg = await db.execute(sql`SELECT to_char(fecha_factura::date,'YYYY-MM-DD') AS fecha, SUM(total_pagar) AS egresos FROM compras WHERE estado='ACTIVO' AND fecha_factura::date BETWEEN ${desde} AND ${hasta} GROUP BY 1`);
  const mapE = new Map((eg.rows as { fecha: string; egresos: string }[]).map((e) => [e.fecha, Number(e.egresos)]));
  const flujo_diario = (fl.rows as { dia: string; ingresos: string }[]).map((d) => ({ fecha: d.dia, ingresos: r2(d.ingresos), egresos: r2(mapE.get(d.dia) ?? 0), neto: r2(Number(d.ingresos) - (mapE.get(d.dia) ?? 0)) }));

  const estado_resultados: Record<string, unknown> = {}; const tot: Record<string, number> = {};
  for (const tipo of ["INGRESO", "GASTO", "COSTO"]) {
    const cs = await db.execute(sql`SELECT id, codigo, nombre, naturaleza FROM plan_cuentas WHERE tipo = ${tipo} AND es_detalle = true AND estado = 'ACTIVO' ORDER BY codigo`);
    const items = []; let total = 0;
    for (const c of cs.rows as { id: number; codigo: string; nombre: string; naturaleza: string }[]) {
      const { saldo } = await saldoCuenta(c.id, c.naturaleza, desde, hasta);
      if (saldo !== 0) { items.push({ codigo: c.codigo, nombre: c.nombre, saldo: r2(Math.abs(saldo)) }); total += Math.abs(saldo); }
    }
    estado_resultados[tipo] = { items, total: r2(total) }; tot[tipo] = total;
  }
  estado_resultados.utilidad_neta = r2(tot.INGRESO - tot.GASTO - tot.COSTO);
  return json({ periodo: { desde, hasta }, ingresos: r2(ingresos), egresos: r2(egresos), utilidad: r2(ingresos - egresos), saldos, flujo_diario, estado_resultados });
});
