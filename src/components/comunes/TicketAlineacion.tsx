import { eq } from "drizzle-orm";
import { db } from "@/db";
import { configuraciones } from "@/db/schema";

// Port de partials/ticket_alineacion.blade.php: ajuste horizontal del ticket (invoice_ticket_offset_mm, -4..+4 mm). Solo al imprimir.
export async function offsetTicketMm(): Promise<number> {
  try {
    const [c] = await db.select({ v: configuraciones.valor }).from(configuraciones).where(eq(configuraciones.clave, "invoice_ticket_offset_mm"));
    const n = parseFloat(c?.v ?? "0");
    return Number.isFinite(n) ? Math.max(-4, Math.min(4, n)) : 0;
  } catch { return 0; }
}

export default async function TicketAlineacion() {
  const mm = await offsetTicketMm();
  return (
    <>
      <meta name="chavix-ticket-offset-mm" content={String(mm)} />
      {mm !== 0 && <style id="chx-ticket-offset">{`@media print{body{position:relative !important;left:${mm}mm !important}}`}</style>}
    </>
  );
}
