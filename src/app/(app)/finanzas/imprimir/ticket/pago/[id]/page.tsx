import { sql } from "drizzle-orm";
import { db } from "@/db";
import { requerirVer, idParam } from "@/lib/finanzas/impresion";
import { notFound } from "next/navigation";
import DocumentoImpreso, { fechaDMY, pad } from "../../../DocumentoImpreso";

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ formato?: string }> }) {
  await requerirVer("finanzas"); const id = await idParam(params); const { formato } = await searchParams;
  const r = await db.execute(sql`SELECT p.*, to_char(p.fecha,'YYYY-MM-DD') AS fecha_s, cp.nombre AS concepto FROM pagos_compras p LEFT JOIN conceptos_pago cp ON cp.id = p.id_concepto WHERE p.id = ${id}`);
  const p = r.rows[0] as Record<string, string> | undefined; if (!p) notFound();
  const det = (t: string, bs: string, sus: string, ref?: string) => ({ description: `${t}: Bs ${Number(bs).toFixed(2)} · $us ${Number(sus).toFixed(2)}${ref ? " · Ref. " + ref : ""}` });
  return <DocumentoImpreso termico documentType="COMPROBANTE DE PAGO" documentTitle="Pago / Egreso" documentNumber={p.nro_documento ?? pad("PAG-", id)} documentDate={fechaDMY(p.fecha_s)} showParties
    supplierInfo={{ nombre: p.pagar_a ?? "S/N" }} additionalInfo={{ Concepto: p.concepto ?? "-", Glosa: p.glosa ?? "-", "Total $us": Number(p.total_sus).toFixed(2), Responsable: p.responsable ?? "-", Estado: p.estado ?? "-" }}
    items={[det("Efectivo", p.efectivo_bs, p.efectivo_sus, p.efectivo_referencia), det("Tarjeta", p.tarjeta_bs, p.tarjeta_sus, p.tarjeta_referencia)]} totals={{ total: Number(p.total_bs) }} />;
}
