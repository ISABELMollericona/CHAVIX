import { sql } from "drizzle-orm";
import { db } from "@/db";
import { requerirVer, idParam } from "@/lib/finanzas/impresion";
import { notFound, redirect } from "next/navigation";
import { respuestaCarta, fechaDMY, pad } from "../../carta";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  await requerirVer("finanzas_conciliacion_bancaria"); const id = await idParam(params); const url = new URL(req.url); if (url.searchParams.get("formato") === "thermal") redirect(`/finanzas/imprimir/ticket/conciliacion/${id}`);
  const r = await db.execute(sql`SELECT c.*, to_char(c.fecha_conciliacion - interval '4 hours', 'YYYY-MM-DD"T"HH24:MI:SS') AS fecha_local, m.descripcion, m.tipo, m.monto, m.numero_transaccion, m.numero_cuenta,
    u.nombre AS responsable, f.numero_factura, COALESCE(NULLIF(k.nro_factura, ''), '#' || k.id) AS numero_compra FROM conciliacion_bancaria c
    LEFT JOIN movimientos_bancarios m ON m.id = c.id_movimiento_banco LEFT JOIN usuarios u ON u.id = c.id_usuario LEFT JOIN facturas f ON f.id = c.id_factura LEFT JOIN compras k ON k.id = c.id_compra WHERE c.id = ${id}`);
  const c = r.rows[0] as Record<string, string> | undefined; if (!c) notFound();
  return respuestaCarta({
    documentType: "CONCILIACIÓN BANCARIA", documentNumber: pad("CON-", id), documentDate: fechaDMY(c.fecha_local),
    additionalInfo: { "Cuenta": c.numero_cuenta ?? "-", "Transacción": c.numero_transaccion ?? "-", Movimiento: c.descripcion ?? "-", Tipo: c.tipo ?? "-", Estado: c.estado ?? "-", Diferencia: (Number(c.diferencia) || 0).toFixed(2), Responsable: c.responsable ?? "-", ...(c.id_compra ? { "Compra Ref.": c.numero_compra ?? "-" } : { "Factura Ref.": c.numero_factura ?? "-" }) },
    items: [{ description: "Conciliación — " + (c.descripcion ?? "Movimiento bancario") }], total: Number(c.monto ?? 0), observations: c.observacion_problema ?? ""
  });
}
