import { sql } from "drizzle-orm";
import { db } from "@/db";
import { conAcceso, json, err, q } from "@/lib/finanzas/http";

export const GET = (req: Request) => conAcceso("finanzas_conciliacion_bancaria", "ver", async () => {
  const p = q(req); const a = p.get("fecha_inicio"), z = p.get("fecha_fin");
  if (!a || !z) return err("fecha_inicio y fecha_fin son obligatorias", 422, "error");
  const r = await db.execute(sql`SELECT m.id, m.tipo, m.monto, (SELECT string_agg(c.estado, ',') FROM conciliacion_bancaria c WHERE c.id_movimiento_banco = m.id) AS estados
    FROM movimientos_bancarios m WHERE m.fecha_movimiento BETWEEN ${a} AND ${z} ${p.get("sucursal_id") ? sql`AND m.sucursal_id = ${Number(p.get("sucursal_id"))}` : sql``}`);
  const m = r.rows as { tipo: string; monto: string; estados: string | null }[];
  const conc = m.filter((x) => x.estados?.includes("CONCILIADA")).length, vari = m.filter((x) => x.estados?.includes("VARIACION_PENDIENTE")).length;
  const sum = (t: string) => m.filter((x) => x.tipo === t).reduce((s, x) => s + Number(x.monto), 0);
  return json({ saldo_banco: sum("DEPOSITO") - sum("RETIRO"), total_movimientos: m.length, movimientos_conciliados: conc,
    porcentaje_conciliacion: m.length ? (conc / m.length) * 100 : 0, movimientos_pendientes: m.length - conc, variaciones: vari });
});
