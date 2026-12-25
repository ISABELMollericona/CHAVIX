import { con } from "@/lib/ventas/api";

export const maxDuration = 60;

import { q, sql } from "@/lib/siat/db";
export const GET = con("impuestos|ventas_facturacion", "ver", async () => ({ success: true, data: await q(sql`SELECT * FROM siat_paquetes WHERE estado_paquete <> 'anulado' ORDER BY id DESC LIMIT 100`) }));
