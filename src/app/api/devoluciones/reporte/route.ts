import { con } from "@/lib/ventas/api";
import { reporte } from "@/lib/ventas/devoluciones";
export const GET = con("ventas_devoluciones", "ver", async (_a, req) => { const q = new URL(req.url).searchParams; return reporte({ fecha_inicio: q.get("fecha_inicio"), fecha_fin: q.get("fecha_fin") }); });
