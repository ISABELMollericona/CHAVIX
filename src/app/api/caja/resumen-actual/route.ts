import { con } from "@/lib/ventas/api";
import { sesionActual } from "@/lib/ventas/caja";

/** Resumen ligero de la caja abierta del usuario (lo consume el panel de Facturación). */
export const GET = con(null, "ver", async (a) => {
  const s = await sesionActual(a.usuario.id);
  if (!s) return { abierta: false, saldo: 0 };
  return { abierta: true, saldo: s.total_esperado, total_ventas: s.total_ventas, cantidad_ventas: s.cantidad_ventas, fecha_apertura: s.fecha_apertura };
});
