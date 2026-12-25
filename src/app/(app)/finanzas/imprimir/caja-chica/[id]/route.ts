import { sql } from "drizzle-orm";
import { db } from "@/db";
import { requerirVer, idParam } from "@/lib/finanzas/impresion";
import { notFound, redirect } from "next/navigation";
import { respuestaCarta, fechaDMY, pad } from "../../carta";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  await requerirVer("finanzas"); const id = await idParam(params); const url = new URL(req.url); if (url.searchParams.get("formato") === "thermal") redirect(`/finanzas/imprimir/ticket/caja-chica/${id}`);
  const r = await db.execute(sql`SELECT c.*, u.nombre AS solicitante FROM caja_chica c LEFT JOIN usuarios u ON u.id = c.id_usuario WHERE c.id = ${id}`);
  const c = r.rows[0] as Record<string, string> | undefined; if (!c) notFound();
  return respuestaCarta({
    documentType: "COMPROBANTE CAJA CHICA", documentNumber: c.numero_comprobante ?? pad("CC-", id), documentDate: fechaDMY(c.fecha_solicitud),
    additionalInfo: { Beneficiario: c.beneficiario ?? "-", Concepto: c.concepto ?? "-", Solicitante: c.solicitante ?? "-", "Fondo (Bs)": Number(c.monto_fondo).toFixed(2), "Gasto (Bs)": Number(c.monto_gasto ?? 0).toFixed(2), Estado: c.estado ?? "-" },
    items: [{ description: c.concepto ?? "Gasto caja chica" }], total: Number(c.monto_gasto ?? 0), observations: c.observaciones ?? ""
  });
}
