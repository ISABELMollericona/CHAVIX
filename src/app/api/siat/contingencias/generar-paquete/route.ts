import { con } from "@/lib/ventas/api";

export const maxDuration = 300;

import { generarPaquete } from "@/lib/siat/paquetes";
export const POST = con("impuestos|ventas_facturacion", "crear", async (a, req) => {
  const b = (await req.json().catch(() => ({}))) as Record<string, any>;
  const r = await generarPaquete({ idEvento: Number(b.id_evento), sector: b.sector ? Number(b.sector) : undefined, pv: b.pv !== undefined ? Number(b.pv) : undefined, cafc: b.cafc, idUsuario: a.usuario.id, req });
  return Response.json(r, { status: r.success ? 200 : 422 });
});
