import { con } from "@/lib/ventas/api";

export const maxDuration = 60;

import { iniciarEvento } from "@/lib/siat/eventos";
export const POST = con("impuestos|ventas_facturacion", "crear", async (a, req) => {
  const b = (await req.json().catch(() => ({}))) as Record<string, any>;
  const r = await iniciarEvento({ codigoEvento: Number(b.codigo_evento), descripcion: b.descripcion, pv: Number(b.pv ?? 0), inicio: new Date(b.inicio), fin: new Date(b.fin ?? Date.now()), idUsuario: a.usuario.id, req });
  return Response.json(r, { status: r.success ? 200 : 422 });
});
