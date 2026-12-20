import { con } from "@/lib/ventas/api";
import { historial } from "@/lib/ventas/caja";
export const GET = con("ventas_cajayarqueo", "ver", async (_a, req) => {
  const q = new URL(req.url).searchParams;
  try { return await historial({ estado: q.get("estado"), fecha_desde: q.get("fecha_desde"), fecha_hasta: q.get("fecha_hasta") }); } catch (e) { console.error(e); return []; }
});
