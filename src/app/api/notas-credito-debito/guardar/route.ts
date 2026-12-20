import { con } from "@/lib/ventas/api";

export const maxDuration = 120;

import { guardarNota } from "@/lib/siat/notas-service";
export const POST = con("ventas_notacredito_debito", "crear", async (a, req) => {
  const r = await guardarNota((await req.json().catch(() => ({}))) as Record<string, any>, { id: a.usuario.id, nombre: a.usuario.nombre }, req);
  return Response.json(r.body, { status: r.status });
});
