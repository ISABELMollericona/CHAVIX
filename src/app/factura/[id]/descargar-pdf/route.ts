import { generarTicketPdf } from "@/lib/siat/ticket-pdf";
import { generarCartaPdf } from "@/lib/siat/carta-pdf";
import { con } from "@/lib/ventas/api";

export const maxDuration = 60;

/** GET /factura/{id}/descargar-pdf (FacturasController::descargarPdf): el PDF ticket como archivo. */
export const GET = con<{ id: string }>("ventas_facturacion", "ver", async (_a, _req, p) => {
  const id = Number(p.id);
  try {
    if (!Number.isInteger(id)) throw new Error("identificador inválido");
    const pdf = (new URL(_req.url).searchParams.get("formato") ?? "").match(/^(carta|letter)$/i) ? await generarCartaPdf(id) : await generarTicketPdf(id);
    return new Response(Buffer.from(pdf), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="Factura_${String(id).padStart(7, "0")}.pdf"` } });
  } catch (e) { return Response.json({ success: false, message: "Error al descargar PDF: " + (e as Error).message }, { status: 404 }); }
});
