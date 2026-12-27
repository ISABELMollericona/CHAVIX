import { con } from "@/lib/ventas/api";

export const maxDuration = 60;

import { q, sql } from "@/lib/siat/db";
import { vigente } from "@/lib/siat/paquetes";
export const GET = con("impuestos|ventas_facturacion", "ver", async () => {
  const [r] = await q(sql`SELECT (SELECT count(*) FROM siat_facturas WHERE codigo_emision = 2 AND estado_general = 'pendiente' AND paquete_id IS NULL AND ${vigente})::int AS pendientes,
    (SELECT count(*) FROM siat_paquetes WHERE estado_paquete <> 'anulado')::int AS paquetes, (SELECT count(*) FROM siat_eventos WHERE estado_evento IN ('registrado','pendiente'))::int AS eventos_activos,
    (SELECT count(*) FROM siat_facturas WHERE paquete_id IS NOT NULL AND estado_general = 'pendiente')::int AS en_paquete,
    (SELECT count(*) FROM siat_facturas WHERE estado_siat IN ('ENVIADA','ACEPTADA','VALIDADA'))::int AS enviadas`);
  // Evento ya registrado en el SIN y aún abierto (lo usa el paso 4 del simulador si se perdió el motivo local)
  const [ev] = await q<{ id: number; codigo_evento: number }>(sql`SELECT id, codigo_evento FROM siat_eventos WHERE estado_evento = 'registrado' AND codigo_recepcion IS NOT NULL ORDER BY id DESC LIMIT 1`);
  return { success: true, ...r, evento_activo: ev ? { id: ev.id, motivo: ev.codigo_evento } : null };
});
