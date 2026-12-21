import { sql } from "drizzle-orm";
import { db } from "@/db";
import { requerirVer, idParam } from "@/lib/finanzas/impresion";
import { notFound } from "next/navigation";
import DocumentoImpreso, { fechaDMY, pad } from "../../DocumentoImpreso";

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ formato?: string }> }) {
  await requerirVer("finanzas"); const id = await idParam(params); const { formato } = await searchParams;
  const r = await db.execute(sql`SELECT c.*, cl.nombre AS cliente_nombre, cl.nit_ci, COALESCE(f.numero_factura, c.numero_factura) AS numero_factura FROM cobros_ingresos c
    LEFT JOIN clientes cl ON cl.id = c.id_cliente LEFT JOIN facturas f ON f.id = c.id_factura WHERE c.id = ${id}`);
  const c = r.rows[0] as Record<string, string> | undefined; if (!c) notFound();
  return <DocumentoImpreso termico={formato === "thermal"} documentType="COMPROBANTE DE COBRO" documentTitle="Cobro / Ingreso" documentNumber={pad("COB-", id)} documentDate={fechaDMY(c.created_at)} showParties
    clientInfo={{ nombre: c.cliente_nombre ?? c.cliente ?? "S/N", nit: c.nit_ci ?? "S/N" }}
    additionalInfo={{ Factura: c.numero_factura ?? (c.id_factura ? "F-" + c.id_factura : "-"), "Medio Pago": c.medio_pago ?? "-", Referencia: c.referencia ?? "-", Estado: c.estado ?? "-" }}
    items={[{ description: "Cobro recibido" }]} totals={{ total: Number(c.monto) }} observations={c.observaciones ?? ""} showSignatures />;
}
