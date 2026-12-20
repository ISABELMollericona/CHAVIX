import { con } from "@/lib/ventas/api";

export const maxDuration = 60;

import { filaConfig, renovarCuis } from "@/lib/siat/credenciales";
export const POST = con<{ pv: string }>("impuestos|configuraciones", "editar", async (a, _req, p) => {
  const f = await filaConfig(Number(p.pv));
  if (!f) return Response.json({ success: false, message: "Sin configuración para el punto de venta" }, { status: 404 });
  return renovarCuis(f, a.usuario.id);
});
