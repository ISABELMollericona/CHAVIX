import { sql } from "drizzle-orm";
import { db } from "@/db";
import { requerirVer, idParam } from "@/lib/finanzas/impresion";
import { notFound } from "next/navigation";
import DocumentoImpreso, { fechaDMY, pad } from "../../DocumentoImpreso";

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ formato?: string }> }) {
  await requerirVer("finanzas"); const id = await idParam(params); const { formato } = await searchParams;
  const r = await db.execute(sql`SELECT c.*, to_char(c.fecha_vencimiento,'DD/MM/YYYY') AS venc, cl.nombre AS cliente_nombre, cl.nit_ci, f.numero_factura
    FROM cuentas_por_cobrar c LEFT JOIN clientes cl ON cl.id = c.id_cliente LEFT JOIN facturas f ON f.id = c.id_factura WHERE c.id = ${id}`);
  const c = r.rows[0] as Record<string, string> | undefined; if (!c) notFound();
  const monto = Number(c.monto_pendiente ?? c.monto_original); const fac = c.numero_factura ?? "F-" + c.id_factura;
  return <DocumentoImpreso termico={formato === "thermal"} documentType="RECIBO DE COBRO" documentTitle="Recibo" documentNumber={pad("REC-", id)} documentDate={fechaDMY()} showParties
    clientInfo={{ nombre: c.cliente_nombre ?? "S/N", nit: c.nit_ci ?? "S/N" }} additionalInfo={{ Factura: fac, Vencimiento: c.venc ?? "-", Estado: c.estado ?? "-" }}
    items={[{ description: "Cobro pendiente — Factura " + fac }]} totals={{ total: monto }} observations={c.observaciones ?? ""} showSignatures />;
}
