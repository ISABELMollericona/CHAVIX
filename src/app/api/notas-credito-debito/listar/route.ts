import { con } from "@/lib/ventas/api";

export const maxDuration = 60;

import { listarNotas } from "@/lib/siat/notas-service";
export const GET = con("ventas_notacredito_debito", "ver", async (_a, req) => {
  const s = new URL(req.url).searchParams;
  return { success: true, data: await listarNotas({ fecha_inicio: s.get("fecha_inicio") ?? undefined, fecha_fin: s.get("fecha_fin") ?? undefined, campo: s.get("campo") ?? undefined, buscar: s.get("buscar") ?? undefined }) };
});
