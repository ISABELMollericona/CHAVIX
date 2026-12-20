import { con } from "@/lib/ventas/api";

export const maxDuration = 60;

import { detalleNota } from "@/lib/siat/notas-service";
export const GET = con<{ id: string }>("ventas_notacredito_debito", "ver", async (_a, _r, p) => {
  const d = await detalleNota(Number(p.id));
  return d ? { success: true, data: d } : Response.json({ success: false, message: "Nota no encontrada" }, { status: 404 });
});
