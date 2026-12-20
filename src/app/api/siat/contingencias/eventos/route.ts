import { con } from "@/lib/ventas/api";

export const maxDuration = 60;

import { listarEventos, eventosActivos } from "@/lib/siat/eventos";
export const GET = con("impuestos|ventas_facturacion", "ver", async (_a, req) => ({ success: true, data: new URL(req.url).searchParams.get("activos") ? await eventosActivos() : await listarEventos() }));
