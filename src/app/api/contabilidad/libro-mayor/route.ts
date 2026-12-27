import { sql } from "drizzle-orm";
import { db } from "@/db";
import { conAcceso, json, err, q, r2 } from "@/lib/finanzas/http";

export const GET = (req: Request) => conAcceso("contabilidad_plancuentas|contabilidad_librodiario|contabilidad_libromayor", "ver", async () => {
  const p = q(req); const idc = Number(p.get("id_cuenta"));
  if (!idc) return err("id_cuenta requerido", 422);
  const c = await db.execute(sql`SELECT * FROM plan_cuentas WHERE id = ${idc}`);
  const cuenta = c.rows[0] as Record<string, unknown> | undefined;
  if (!cuenta) return err("La cuenta no existe", 422);
  const r = await db.execute(sql`SELECT d.id, to_char(a.fecha,'YYYY-MM-DD') AS fecha, a.numero_asiento, a.glosa, d.glosa_detalle, d.debe, d.haber, a.estado
    FROM detalle_libro_diario d JOIN libro_diario a ON a.id = d.id_asiento
    WHERE d.activo AND d.id_cuenta = ${idc} AND a.estado <> 'ANULADO'
    ${p.get("fecha_desde") ? sql`AND a.fecha >= ${p.get("fecha_desde")}` : sql``} ${p.get("fecha_hasta") ? sql`AND a.fecha <= ${p.get("fecha_hasta")}` : sql``}
    ORDER BY a.fecha, d.id`);
  // Con "Desde", el saldo parte de lo acumulado antes de esa fecha.
  let saldo = 0, td = 0, th = 0;
  if (p.get("fecha_desde")) {
    const a = await db.execute(sql`SELECT COALESCE(SUM(d.debe),0) AS d, COALESCE(SUM(d.haber),0) AS h
      FROM detalle_libro_diario d JOIN libro_diario a ON a.id = d.id_asiento
      WHERE d.activo AND d.id_cuenta = ${idc} AND a.estado <> 'ANULADO' AND a.fecha < ${p.get("fecha_desde")}`);
    const t = a.rows[0] as { d: string; h: string };
    saldo = cuenta.naturaleza === "DEUDORA" ? Number(t.d) - Number(t.h) : Number(t.h) - Number(t.d);
  }
  const saldo_anterior = r2(saldo);
  const movimientos = (r.rows as Record<string, string>[]).map((m) => {
    const d = Number(m.debe), h = Number(m.haber); td += d; th += h;
    saldo += cuenta.naturaleza === "DEUDORA" ? d - h : h - d;
    return { ...m, saldo: r2(saldo) };
  });
  return json({ success: true, cuenta, saldo_anterior, movimientos, total_debe: r2(td), total_haber: r2(th), saldo_final: r2(saldo) });
});
