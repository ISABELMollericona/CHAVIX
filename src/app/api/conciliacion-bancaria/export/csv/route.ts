import { sql } from "drizzle-orm";
import { db } from "@/db";
import { conAcceso, err, q } from "@/lib/finanzas/http";

export const GET = (req: Request) => conAcceso("finanzas_conciliacion_bancaria", "descargar", async () => {
  const p = q(req); const a = p.get("fecha_inicio"), z = p.get("fecha_fin");
  if (!a || !z) return err("fecha_inicio y fecha_fin son obligatorias", 422, "error");
  const r = await db.execute(sql`SELECT to_char(m.fecha_movimiento,'YYYY-MM-DD') AS fecha, m.tipo, m.descripcion, m.monto, c.id_factura, c.id_compra, c.estado, c.observacion_problema
    FROM movimientos_bancarios m LEFT JOIN LATERAL (SELECT * FROM conciliacion_bancaria x WHERE x.id_movimiento_banco = m.id ORDER BY x.id LIMIT 1) c ON true
    WHERE m.fecha_movimiento BETWEEN ${a} AND ${z} ${p.get("tipo") ? sql`AND m.tipo = ${p.get("tipo")}` : sql``} ORDER BY m.id`);
  let csv = "\uFEFFFecha,Tipo,Descripción,Monto,Documento,Estado,Observación\n";
  for (const m of r.rows as Record<string, string | null>[]) {
    const doc = m.id_factura ? "Fact#" + m.id_factura : m.id_compra ? "Comp#" + m.id_compra : "";
    const celda = (v: string | null) => (/[",\n\r]/.test(v ?? "") ? `"${v!.replace(/"/g, '""')}"` : v ?? "");
    csv += `${m.fecha},${m.tipo},${celda(m.descripcion)},${m.monto},${doc},${m.estado ?? "PENDIENTE"},${celda(m.observacion_problema)}\n`;
  }
  return new Response(csv, { headers: { "Content-Type": "text/csv", "Content-Disposition": `attachment; filename="conciliacion_${new Date(Date.now() - 4 * 3600_000).toISOString().slice(0, 10)}.csv"` } });
});
