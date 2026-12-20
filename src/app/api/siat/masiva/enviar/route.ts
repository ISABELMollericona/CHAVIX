import { con } from "@/lib/ventas/api";

export const maxDuration = 300;

import { enviarMasiva } from "@/lib/siat/paquetes";
export const POST = con("impuestos|ventas_facturacion", "crear", async (a, req) => {
  const b = (await req.json().catch(() => ({}))) as Record<string, any>;
  const r = await enviarMasiva((b.ids ?? []).map(Number), { sector: b.sector ? Number(b.sector) : undefined, pv: Number(b.pv ?? 0), idUsuario: a.usuario.id, req });
  return Response.json(r);
});
