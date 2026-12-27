import { con } from "@/lib/ventas/api";
import { pendientes } from "@/lib/siat/paquetes";
import { fechaSiat } from "@/lib/siat/tiempo";

/** Aviso del Inicio: facturas en contingencia sin paquete (equivalente a ContingenciasController::pendientesInicio). */
// Fecha en hora de Bolivia: el servidor publicado está en UTC y una factura de la noche saldría con el día siguiente.
const fmt = (d: Date) => fechaSiat(d).slice(0, 10).split("-").reverse().join("/");

export const GET = con("inicio|impuestos|ventas_facturacion", "ver", async () => {
  const filas = await pendientes();
  if (!filas.length) return { success: true, hay_pendientes: false, cantidad: 0 };
  const fechas = filas.map((f) => f.fechaGeneracionCuf).filter((d): d is Date => !!d).sort((a, b) => a.getTime() - b.getTime());
  const cufd = filas.find((f) => f.cufdUsado)?.cufdUsado ?? null;
  return {
    success: true, hay_pendientes: true, cantidad: filas.length,
    fecha_desde: fechas.length ? fmt(fechas[0]) : null, fecha_hasta: fechas.length ? fmt(fechas[fechas.length - 1]) : null,
    cufd, cufd_corto: cufd ? cufd.slice(0, 24) + "..." : null,
  };
});
