import { sql } from "drizzle-orm";
import { db } from "@/db";
import { conAcceso, json, err, q, hoy, inicioMes, r2 } from "@/lib/finanzas/http";

export const GET = (req: Request) => conAcceso("impuestos", "ver", async () => {
  const p = q(req); const cod = p.get("codigo_cuenta");
  if (!cod) return err("codigo_cuenta requerido", 422);
  const c = await db.execute(sql`SELECT * FROM plan_cuentas WHERE codigo = ${cod}`);
  if (!c.rows.length) return json({ success: false, message: "Cuenta no encontrada." }, 404);
  const desde = p.get("fecha_desde") || inicioMes(), hasta = p.get("fecha_hasta") || hoy();
  const r = await db.execute(sql`SELECT to_char(a.fecha,'YYYY-MM-DD') AS fecha, a.numero_asiento AS asiento, a.glosa, d.debe, d.haber, a.documento_referencia AS referencia
    FROM detalle_libro_diario d JOIN libro_diario a ON a.id = d.id_asiento
    WHERE d.id_cuenta = ${(c.rows[0] as { id: number }).id} AND d.activo AND a.estado <> 'ANULADO' AND a.fecha BETWEEN ${desde} AND ${hasta} ORDER BY a.fecha, d.id`);
  const movimientos = (r.rows as Record<string, string>[]).map((m) => ({ ...m, debe: r2(m.debe), haber: r2(m.haber) }));
  return json({ cuenta: c.rows[0], movimientos });
});
