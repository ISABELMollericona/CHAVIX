import { sql } from "drizzle-orm";
import { db } from "@/db";
import { requerirVer, idParam } from "@/lib/finanzas/impresion";
import { notFound } from "next/navigation";
import DocumentoImpreso, { fechaDMY, pad } from "../../../DocumentoImpreso";

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ formato?: string }> }) {
  await requerirVer("finanzas"); const id = await idParam(params); const { formato } = await searchParams;
  const r = await db.execute(sql`SELECT c.*, u.nombre AS solicitante FROM caja_chica c LEFT JOIN usuarios u ON u.id = c.id_usuario WHERE c.id = ${id}`);
  const c = r.rows[0] as Record<string, string> | undefined; if (!c) notFound();
  return <DocumentoImpreso termico documentType="COMPROBANTE CAJA CHICA" documentTitle="Caja Chica" documentNumber={c.numero_comprobante ?? pad("CC-", id)} documentDate={fechaDMY(c.fecha_solicitud)}
    additionalInfo={{ Beneficiario: c.beneficiario ?? "-", Concepto: c.concepto ?? "-", Solicitante: c.solicitante ?? "-", "Fondo (Bs)": Number(c.monto_fondo).toFixed(2), "Gasto (Bs)": Number(c.monto_gasto ?? 0).toFixed(2), Estado: c.estado ?? "-" }}
    items={[{ description: c.concepto ?? "Gasto caja chica" }]} totals={{ total: Number(c.monto_gasto ?? 0) }} observations={c.observaciones ?? ""} />;
}
