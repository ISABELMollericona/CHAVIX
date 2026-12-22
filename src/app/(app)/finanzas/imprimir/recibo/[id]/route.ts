import { sql } from "drizzle-orm";
import { db } from "@/db";
import { requerirVer, idParam } from "@/lib/finanzas/impresion";
import { notFound, redirect } from "next/navigation";
import { respuestaCarta, fechaDMY, pad } from "../../carta";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  await requerirVer("finanzas"); const id = await idParam(params); const url = new URL(req.url); if (url.searchParams.get("formato") === "thermal") redirect(`/finanzas/imprimir/ticket/recibo/${id}`);
  const r = await db.execute(sql`SELECT c.*, to_char(c.fecha_vencimiento,'DD/MM/YYYY') AS venc, cl.nombre AS cliente_nombre, cl.nit_ci, f.numero_factura
    FROM cuentas_por_cobrar c LEFT JOIN clientes cl ON cl.id = c.id_cliente LEFT JOIN facturas f ON f.id = c.id_factura WHERE c.id = ${id}`);
  const c = r.rows[0] as Record<string, string> | undefined; if (!c) notFound();
  const monto = Number(c.monto_pendiente ?? c.monto_original); const fac = c.numero_factura ?? "F-" + c.id_factura;
  return respuestaCarta({
    documentType: "RECIBO DE COBRO", documentNumber: pad("REC-", id), documentDate: fechaDMY(),
    clientInfo: { nombre: c.cliente_nombre ?? "S/N", nit: c.nit_ci ?? "S/N" }, additionalInfo: { Factura: fac, Vencimiento: c.venc ?? "-", Estado: c.estado ?? "-" },
    items: [{ description: "Cobro pendiente — Factura " + fac }], total: monto, observations: c.observaciones ?? ""
  });
}
