import { con } from "@/lib/ventas/api";

export const maxDuration = 60;

import { q, sql } from "@/lib/siat/db";
// Solo lotes masivos: los paquetes de contingencia (con evento) se ven en el Panel SIAT
export const GET = con("impuestos|ventas_facturacion", "ver", async () => ({ success: true, data: await q(sql`SELECT * FROM siat_paquetes WHERE estado_paquete <> 'anulado' AND (notas = 'masiva' OR (id_evento IS NULL AND codigo_recepcion_evento_siat IS NULL)) ORDER BY id DESC LIMIT 100`) }));
