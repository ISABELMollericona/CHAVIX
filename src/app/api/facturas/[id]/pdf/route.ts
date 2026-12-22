import { autorizar } from "@/lib/auth/guard";
import { generarTicketPdf } from "@/lib/siat/ticket-pdf";
import { generarCartaPdf } from "@/lib/siat/carta-pdf";

export const maxDuration = 60;

/** Descarga del PDF ticket (TicketPdfService). */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const a = await autorizar("ventas_facturacion|ventas_historial", "ver");
  if ("res" in a) return a.res;
  const id = Number((await ctx.params).id);
  try {
    const pdf = (new URL(_req.url).searchParams.get("formato") ?? "").match(/^(carta|letter)$/i) ? await generarCartaPdf(id) : await generarTicketPdf(id);
    return new Response(Buffer.from(pdf), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="Factura_${String(id).padStart(7, "0")}.pdf"` } });
  } catch (e) { return Response.json({ success: false, error: (e as Error).message }, { status: 404 }); }
}
