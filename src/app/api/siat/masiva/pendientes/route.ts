import { con } from "@/lib/ventas/api";

export const maxDuration = 60;

import { pendientesMasiva } from "@/lib/siat/paquetes";
export const GET = con("impuestos|ventas_facturacion", "ver", async () => ({ success: true, data: await pendientesMasiva() }));
