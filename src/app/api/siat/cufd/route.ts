import { con } from "@/lib/ventas/api";

export const maxDuration = 60;

import { obtenerConfiguracionCompleta } from "@/lib/siat/credenciales";
export const GET = con("impuestos|configuraciones", "ver", async (_a, req) => {
  const pv = Number(new URL(req.url).searchParams.get("pv") ?? 0);
  const c = await obtenerConfiguracionCompleta(pv);
  return { success: !!c, cufd: c?.cufd ?? null, codigo_control: c?.codigoControlCufd ?? null };
});
export const POST = con("impuestos|configuraciones", "editar", async (a, req) => {
  const { filaDelPuntoVenta, renovarCufd } = await import("@/lib/siat/credenciales");
  const pv = Number(new URL(req.url).searchParams.get("pv") ?? 0);
  const f = await filaDelPuntoVenta(pv);
  if (!f) return Response.json({ success: false, message: `El punto de venta ${pv} no está registrado en el ambiente SIAT activo.` }, { status: 404 });
  if (f.fechaVigenciaCuis && f.fechaVigenciaCuis.getTime() < Date.now())
    return Response.json({ success: false, message: `El CUIS del punto de venta ${pv} está vencido. Use primero «Renovar CUIS».` }, { status: 422 });
  return renovarCufd(f, a.usuario.id);
});
