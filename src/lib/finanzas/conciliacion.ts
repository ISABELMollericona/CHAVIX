import { sql } from "drizzle-orm";
import { db } from "@/db";
import { conciliacionBancaria } from "@/db/schema";
import { eq } from "drizzle-orm";

type Mov = { id: number; monto: string; tipo: string; fecha_movimiento: string };
const mas = (f: string, d: number) => { const x = new Date(f + "T12:00:00"); x.setDate(x.getDate() + d); return x.toISOString().slice(0, 10); };

async function upsert(idMov: number, valores: Partial<typeof conciliacionBancaria.$inferInsert>) {
  const [e] = await db.select({ id: conciliacionBancaria.id }).from(conciliacionBancaria).where(eq(conciliacionBancaria.idMovimientoBanco, idMov)).limit(1);
  if (e) await db.update(conciliacionBancaria).set({ ...valores, updatedAt: new Date() }).where(eq(conciliacionBancaria.id, e.id));
  else await db.insert(conciliacionBancaria).values({ idMovimientoBanco: idMov, ...valores });
}
export { upsert as upsertConciliacion };

/** ReconciliadorBancarioService::reconciliarPeriodo (depósitos↔facturas, retiros↔compras). */
export async function reconciliarPeriodo(desde: string, hasta: string) {
  // Los movimientos que ya tienen documento (vinculado a mano o antes) no se vuelven a tocar.
  const movs = (await db.execute(sql`SELECT id, monto, tipo, to_char(fecha_movimiento,'YYYY-MM-DD') AS fecha_movimiento FROM movimientos_bancarios m
    WHERE fecha_movimiento BETWEEN ${desde} AND ${hasta}
    AND NOT EXISTS (SELECT 1 FROM conciliacion_bancaria c WHERE c.id_movimiento_banco = m.id AND (c.id_factura IS NOT NULL OR c.id_compra IS NOT NULL))
    ORDER BY id`)).rows as Mov[];
  const res = { total_movimientos: 0, conciliados: 0, pendientes: 0, variaciones: 0, detalle: [] as unknown[] };
  for (const m of movs) {
    res.total_movimientos++;
    const monto = Number(m.monto); const dep = m.tipo === "DEPOSITO";
    const tabla = dep ? sql.raw("facturas") : sql.raw("compras");
    const colM = sql.raw(dep ? "total" : "total_pagar"), colF = sql.raw(dep ? "(COALESCE(fecha_emision, fecha) - interval '4 hours')::date" : "fecha_factura::date");
    // Solo documentos vigentes y que no estén ya vinculados a otro movimiento.
    const vigente = sql.raw(dep ? "estado = 'EMITIDA' AND NOT EXISTS (SELECT 1 FROM conciliacion_bancaria c WHERE c.id_factura = facturas.id)"
      : "estado = 'ACTIVO' AND NOT EXISTS (SELECT 1 FROM conciliacion_bancaria c WHERE c.id_compra = compras.id)");
    let ok = false;
    for (const [tol, dias] of [[0, 3], [0.05, 5]] as const) {
      const r = await db.execute(sql`SELECT id, ${colM} AS m FROM ${tabla} WHERE ${colM} >= ${monto * (1 - tol)} AND ${colM} <= ${monto * (1 + tol)}
        AND ${colF} BETWEEN ${mas(m.fecha_movimiento, -dias)} AND ${mas(m.fecha_movimiento, dias)} AND ${vigente} ORDER BY id LIMIT 1`);
      const d = r.rows[0] as { id: number; m: string } | undefined;
      if (!d) continue;
      const dif = tol === 0 ? 0 : Math.round((Number(d.m) - monto) * 100) / 100;
      await upsert(m.id, { ...(dep ? { idFactura: d.id } : { idCompra: d.id }), estado: dif === 0 ? "CONCILIADA" : "VARIACION_PENDIENTE",
        fechaConciliacion: new Date(), diferencia: String(dif), observacionProblema: dif !== 0 ? `Diferencia de monto: ${dif}` : null });
      ok = true; break;
    }
    if (ok) { res.conciliados++; res.detalle.push({ id_movimiento: m.id, estado: "CONCILIADO", monto: m.monto }); }
    else { res.pendientes++; res.detalle.push({ id_movimiento: m.id, estado: "PENDIENTE", monto: m.monto }); }
  }
  return res;
}
