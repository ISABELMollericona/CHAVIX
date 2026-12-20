import { con } from "@/lib/ventas/api";

export const maxDuration = 60;

import { reintentarEmision } from "@/lib/siat/emision";
export const POST = con<{ id: string }>("ventas_facturacion|impuestos", "editar", async (a, req, p) => {
  const r = await reintentarEmision(Number(p.id), { idUsuario: a.usuario.id, req });
  return Response.json(r, { status: r.success ? 200 : 422 });
});
