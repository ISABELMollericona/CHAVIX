import { con } from "@/lib/ventas/api";

export const maxDuration = 60;

import { obtenerConfiguracionCompleta } from "@/lib/siat/credenciales";
export const GET = con("impuestos|configuraciones", "ver", async (_a, req) => {
  const pv = Number(new URL(req.url).searchParams.get("pv") ?? 0);
  const c = await obtenerConfiguracionCompleta(pv);
  return { success: !!c, cufd: c?.cufd ?? null, codigo_control: c?.codigoControlCufd ?? null };
});
export const POST = con("impuestos|configuraciones", "editar", async (a, req) => {
  const { filaConfig, renovarCufd } = await import("@/lib/siat/credenciales");
  const pv = Number(new URL(req.url).searchParams.get("pv") ?? 0);
  const f = await filaConfig(pv);
  if (!f) return Response.json({ success: false, message: "Sin configuración para el punto de venta" }, { status: 404 });
  return renovarCufd(f, a.usuario.id);
});
