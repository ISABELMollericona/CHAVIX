import { con } from "@/lib/ventas/api";

export const maxDuration = 60;

import { obtenerConfiguracionCompleta } from "@/lib/siat/credenciales";
export const GET = con("impuestos|configuraciones", "ver", async (_a, req) => {
  const pv = Number(new URL(req.url).searchParams.get("pv") ?? 0);
  const c = await obtenerConfiguracionCompleta(pv);
  return { success: !!c, cuis: c?.cuis ?? null };
});
