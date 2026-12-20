import { con } from "@/lib/ventas/api";

export const maxDuration = 60;

import { anularNota } from "@/lib/siat/notas-service";
export const POST = con<{ id: string }>("ventas_notacredito_debito", "editar", async (a, req, p) => {
  const b = (await req.json().catch(() => ({}))) as Record<string, any>; const r = await anularNota(Number(p.id), { motivo: b.motivo, codigo_motivo: b.codigo_motivo, idUsuario: a.usuario.id, req });
  return Response.json(r.body, { status: r.status });
});
