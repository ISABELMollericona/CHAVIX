import { con } from "@/lib/ventas/api";

export const maxDuration = 60;

import { pendientes } from "@/lib/siat/paquetes";
export const GET = con("impuestos|ventas_facturacion", "ver", async (_a, req) => { const u = new URL(req.url); return { success: true, data: await pendientes(u.searchParams.get("sector") ? Number(u.searchParams.get("sector")) : undefined) }; });
