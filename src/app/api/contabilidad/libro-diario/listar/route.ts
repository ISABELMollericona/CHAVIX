import { sql } from "drizzle-orm";
import { db } from "@/db";
import { conAcceso, json, q } from "@/lib/finanzas/http";
import { detallesDe } from "@/lib/finanzas/asientos";

export const GET = (req: Request) => conAcceso("contabilidad_plancuentas|contabilidad_librodiario|contabilidad_libromayor", "ver", async () => {
  const p = q(req); const b = p.get("buscar");
  const r = await db.execute(sql`SELECT * FROM libro_diario WHERE 1=1
    ${p.get("fecha_desde") ? sql`AND fecha >= ${p.get("fecha_desde")}` : sql``}
    ${p.get("fecha_hasta") ? sql`AND fecha <= ${p.get("fecha_hasta")}` : sql``}
    ${p.get("tipo_asiento") ? sql`AND tipo_asiento = ${p.get("tipo_asiento")}` : sql``}
    ${p.get("estado") ? sql`AND estado = ${p.get("estado")}` : sql``}
    ${b ? sql`AND (glosa ILIKE ${"%" + b + "%"} OR CAST(numero_asiento AS TEXT) LIKE ${"%" + b + "%"} OR documento_referencia ILIKE ${"%" + b + "%"})` : sql``}
    ORDER BY fecha DESC, numero_asiento DESC`);
  const asientos = await detallesDe(r.rows as Record<string, unknown>[]);
  return json({ success: true, asientos });
});
