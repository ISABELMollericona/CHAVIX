import { eq } from "drizzle-orm";
import { db } from "@/db";
import { notasCreditoDebito } from "@/db/schema";
import { actualizarNota } from "@/lib/siat/notas-service";
import { con } from "@/lib/ventas/api";

export const maxDuration = 60;

/** NotaCreditoDebitoController::actualizar. La pantalla manda en la URL el número de nota, no el id. */
export const PUT = con<{ id: string }>("ventas_notacredito_debito", "editar", async (a, req, p) => {
  const d = (await req.json().catch(() => ({}))) as Record<string, any>;
  const r = await actualizarNota(p.id, d, { id: a.usuario.id }, req);
  // actualizarNota ignora los textos vacíos: la glosa es opcional y se puede vaciar.
  if (r.status === 200 && d.glosa_observacion === "")
    await db.update(notasCreditoDebito).set({ glosaObservacion: null }).where(eq(notasCreditoDebito.id, Number(r.body.nota_id)));
  return Response.json(r.body, { status: r.status });
});
