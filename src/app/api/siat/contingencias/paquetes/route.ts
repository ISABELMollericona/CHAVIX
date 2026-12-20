import { con } from "@/lib/ventas/api";

export const maxDuration = 60;

import { listarPaquetes } from "@/lib/siat/paquetes";
export const GET = con("impuestos|ventas_facturacion", "ver", async () => ({ success: true, data: await listarPaquetes() }));
