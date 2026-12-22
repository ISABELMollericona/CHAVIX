import { con } from "@/lib/ventas/api";

export const maxDuration = 60;

import { q, sql } from "@/lib/siat/db";
export const GET = con("impuestos|ventas_facturacion", "ver", async () => {
  const [r] = await q(sql`SELECT (SELECT count(*) FROM siat_facturas WHERE codigo_emision = 2 AND estado_general = 'pendiente' AND paquete_id IS NULL)::int AS pendientes,
    (SELECT count(*) FROM siat_paquetes)::int AS paquetes, (SELECT count(*) FROM siat_eventos WHERE estado_evento IN ('registrado','pendiente'))::int AS eventos_activos,
    (SELECT count(*) FROM siat_facturas WHERE paquete_id IS NOT NULL AND estado_general = 'pendiente')::int AS en_paquete,
    (SELECT count(*) FROM siat_facturas WHERE estado_siat IN ('ENVIADA','ACEPTADA','VALIDADA'))::int AS enviadas`);
  return { success: true, ...r };
});
