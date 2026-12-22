import { eq } from "drizzle-orm";
import { db } from "@/db";
import { facturas } from "@/db/schema";
import { xmlDeFactura } from "@/lib/siat/emision";
import { con } from "@/lib/ventas/api";
import { formatearXml } from "@/lib/ventas/xml";

/** GET /factura/{id}/descargar-xml (FacturasController::descargarXml). */
export const GET = con<{ id: string }>("ventas_facturacion", "ver", async (_a, _req, p) => {
  const id = Number(p.id);
  const [f] = Number.isInteger(id) ? await db.select({ cuf: facturas.cuf }).from(facturas).where(eq(facturas.id, id)).limit(1) : [];
  const xml = f ? await xmlDeFactura(id) : null;
  if (!xml) return Response.json({ success: false, message: "No hay XML disponible para esta factura." }, { status: 404 });
  const nombre = `Factura_${String(id).padStart(7, "0")}_${(f.cuf ?? "NOCUF").slice(0, 16)}.xml`;
  return new Response(formatearXml(xml), { headers: { "Content-Type": "application/xml; charset=utf-8", "Content-Disposition": `attachment; filename="${nombre}"` } });
});
