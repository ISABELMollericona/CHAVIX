import { con } from "@/lib/ventas/api";
import { ejecutar } from "@/lib/siat/solucionador";

export const maxDuration = 300;

/** GET = diagnóstico (no modifica). POST = reparaciones locales (solo base de datos; no llama al SIN). */
export const GET = con("impuestos|ventas_facturacion", "ver", async (_a, req) => {
  const min = Number(new URL(req.url).searchParams.get("minutos") ?? 30) || 30;
  return { success: true, ...(await ejecutar(false, { minutos: min })) };
});
export const POST = con("impuestos|ventas_facturacion", "editar", async (_a, req) => {
  const b = (await req.json().catch(() => ({}))) as { minutos?: number };
  return { success: true, ...(await ejecutar(true, { minutos: Number(b.minutos) || 30 })) };
});
