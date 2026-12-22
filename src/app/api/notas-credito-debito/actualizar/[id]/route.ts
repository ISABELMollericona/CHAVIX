import { actualizarNota } from "@/lib/siat/notas-service";
import { con } from "@/lib/ventas/api";

export const maxDuration = 60;

/** NotaCreditoDebitoController::actualizar. La pantalla manda en la URL el número de nota, no el id. */
export const PUT = con<{ id: string }>("ventas_notacredito_debito", "editar", async (a, req, p) => {
  const r = await actualizarNota(p.id, (await req.json().catch(() => ({}))) as Record<string, any>, { id: a.usuario.id }, req);
  return Response.json(r.body, { status: r.status });
});
