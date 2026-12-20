import { con } from "@/lib/ventas/api";

export const maxDuration = 60;

import { revertirNota } from "@/lib/siat/notas-service";
export const POST = con<{ id: string }>("ventas_notacredito_debito", "editar", async (a, req, p) => {
  const r = await revertirNota(Number(p.id), { idUsuario: a.usuario.id, req });
  return Response.json(r.body, { status: r.status });
});
