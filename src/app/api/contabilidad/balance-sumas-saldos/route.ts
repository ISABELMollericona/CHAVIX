import { sql } from "drizzle-orm";
import { db } from "@/db";
import { conAcceso, json, q, r2 } from "@/lib/finanzas/http";

export const GET = (req: Request) => conAcceso("contabilidad_plancuentas|contabilidad_librodiario|contabilidad_libromayor", "ver", async () => {
  const p = q(req);
  const r = await db.execute(sql`SELECT c.id, c.codigo, c.nombre, c.tipo, SUM(d.debe) AS total_debe, SUM(d.haber) AS total_haber
    FROM plan_cuentas c JOIN detalle_libro_diario d ON d.id_cuenta = c.id JOIN libro_diario a ON a.id = d.id_asiento
    WHERE d.activo AND c.es_detalle = true AND c.estado = 'ACTIVO' AND a.estado <> 'ANULADO'
    ${p.get("fecha_desde") ? sql`AND a.fecha >= ${p.get("fecha_desde")}` : sql``} ${p.get("fecha_hasta") ? sql`AND a.fecha <= ${p.get("fecha_hasta")}` : sql``}
    GROUP BY c.id, c.codigo, c.nombre, c.tipo ORDER BY c.codigo`);
  const balance = (r.rows as Record<string, string>[]).map((t) => ({ id: Number(t.id), codigo: t.codigo, nombre: t.nombre, tipo: t.tipo, d: Number(t.total_debe), h: Number(t.total_haber) }))
    .filter((t) => t.d !== 0 || t.h !== 0)
    .map((t) => ({ id: t.id, codigo: t.codigo, nombre: t.nombre, tipo: t.tipo, total_debe: r2(t.d), total_haber: r2(t.h),
      saldo_deudor: r2(Math.max(0, t.d - t.h)), saldo_acreedor: r2(Math.max(0, t.h - t.d)) }));
  return json({ success: true, balance });
});
