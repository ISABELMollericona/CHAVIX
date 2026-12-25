import { con } from "@/lib/ventas/api";
import { contarAvisos, leerDescartados } from "@/lib/siat/avisos";

export const maxDuration = 30;

/**
 * Campana de la cabecera: solo cuenta lo pendiente en la base. No llama al SIN.
 * No devuelve hay_pendientes/requiere_evento a propósito: la cabecera registraría eventos y enviaría paquetes sola.
 */
export const GET = con(null, "ver", async ({ usuario }) => {
  const [{ marcas, cantidades: c }, vistos] = await Promise.all([contarAvisos(), leerDescartados(usuario.id)]);
  const activos = Object.fromEntries(Object.entries(c).map(([k, v]) => [k, v > 0]));
  const descartadas = Object.keys(c).filter((k) => vistos[k] === marcas[k]);
  const total = Object.keys(c).filter((k) => activos[k] && !descartadas.includes(k)).length;
  return { success: true, ...c, activos, descartadas, total, conectado: false };
});
