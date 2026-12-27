import { sql } from "drizzle-orm";
import { db } from "@/db";
import { requerirVer, idParam } from "@/lib/finanzas/impresion";
import { notFound, redirect } from "next/navigation";
import { respuestaCarta, fechaDMY, pad } from "../../carta";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  await requerirVer("finanzas"); const id = await idParam(params); const url = new URL(req.url); if (url.searchParams.get("formato") === "thermal") redirect(`/finanzas/imprimir/ticket/cobro/${id}`);
  // created_at está en UTC: el comprobante lleva la fecha de Bolivia (UTC-4).
  const r = await db.execute(sql`SELECT c.*, to_char(c.created_at - interval '4 hours', 'YYYY-MM-DD"T"12:00:00') AS fecha_bo, cl.nombre AS cliente_nombre, cl.nit_ci, COALESCE(f.numero_factura, c.numero_factura) AS numero_factura FROM cobros_ingresos c
    LEFT JOIN clientes cl ON cl.id = c.id_cliente LEFT JOIN facturas f ON f.id = c.id_factura WHERE c.id = ${id}`);
  const c = r.rows[0] as Record<string, string> | undefined; if (!c) notFound();
  return respuestaCarta({
    documentType: "COMPROBANTE DE COBRO", documentNumber: pad("COB-", id), documentDate: fechaDMY(c.fecha_bo),
    clientInfo: { nombre: c.cliente_nombre ?? c.cliente ?? "S/N", nit: c.nit_ci ?? "S/N" },
    additionalInfo: { Factura: c.numero_factura ?? (c.id_factura ? "F-" + c.id_factura : "-"), "Medio Pago": c.medio_pago ?? "-", Referencia: c.referencia ?? "-", Estado: c.estado ?? "-" },
    items: [{ description: "Cobro recibido" }], total: Number(c.monto), observations: c.observaciones ?? ""
  });
}
