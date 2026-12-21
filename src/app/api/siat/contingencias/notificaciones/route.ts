import { con } from "@/lib/ventas/api";
import { q, sql } from "@/lib/siat/db";

export const maxDuration = 30;

/**
 * Campana de la cabecera: solo cuenta lo pendiente en la base. No llama al SIN.
 * No devuelve hay_pendientes/requiere_evento a propósito: la cabecera registraría eventos y enviaría paquetes sola.
 */
export const GET = con(null, "ver", async () => {
  const [r] = await q(sql`SELECT
    (SELECT count(*) FROM siat_facturas WHERE codigo_emision = 2 AND estado_general = 'pendiente' AND paquete_id IS NULL)::int AS facturas_pendientes,
    (SELECT count(*) FROM siat_facturas WHERE estado_siat IN ('RECHAZADA','ERROR','ERROR_CONEXION','VALIDACION_FALLIDA','OBSERVADA') AND paquete_id IS NULL)::int AS facturas_rechazadas,
    (SELECT count(*) FROM siat_paquetes WHERE estado_paquete IN ('pendiente','generado'))::int AS paquetes_pendientes,
    (SELECT count(*) FROM siat_paquetes WHERE estado_paquete = 'error')::int AS paquetes_error`);
  const c = { facturas_pendientes: Number(r.facturas_pendientes), facturas_rechazadas: Number(r.facturas_rechazadas), paquetes_pendientes: Number(r.paquetes_pendientes), paquetes_error: Number(r.paquetes_error) };
  const activos = Object.fromEntries(Object.entries(c).map(([k, v]) => [k, v > 0]));
  return { success: true, ...c, activos, descartadas: [], total: Object.values(activos).filter(Boolean).length, conectado: false };
});
