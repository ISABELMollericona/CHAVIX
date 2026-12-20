import { sql } from "drizzle-orm";
import { db } from "@/db";
import { requerirVer, idParam } from "@/lib/finanzas/impresion";
import { notFound } from "next/navigation";
import DocumentoImpreso, { fechaDMY, pad } from "../../DocumentoImpreso";

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ formato?: string }> }) {
  await requerirVer("finanzas_conciliacion_bancaria"); const id = await idParam(params); const { formato } = await searchParams;
  const r = await db.execute(sql`SELECT c.*, m.descripcion, m.tipo, m.monto, u.nombre AS responsable, f.numero_factura FROM conciliacion_bancaria c
    LEFT JOIN movimientos_bancarios m ON m.id = c.id_movimiento_banco LEFT JOIN usuarios u ON u.id = c.id_usuario LEFT JOIN facturas f ON f.id = c.id_factura WHERE c.id = ${id}`);
  const c = r.rows[0] as Record<string, string> | undefined; if (!c) notFound();
  return <DocumentoImpreso termico={formato === "thermal"} documentType="CONCILIACIÓN BANCARIA" documentTitle="Conciliación Bancaria" documentNumber={pad("CON-", id)} documentDate={fechaDMY(c.fecha_conciliacion)}
    additionalInfo={{ Movimiento: c.descripcion ?? "-", Tipo: c.tipo ?? "-", Estado: c.estado ?? "-", Diferencia: (Number(c.diferencia) || 0).toFixed(2), Responsable: c.responsable ?? "-", "Factura Ref.": c.numero_factura ?? "-" }}
    items={[{ description: "Conciliación — " + (c.descripcion ?? "Movimiento bancario") }]} totals={{ total: Number(c.monto ?? 0) }} observations={c.observacion_problema ?? ""} showSignatures />;
}
