/**
 * PUNTO DE INTEGRACIÓN con el módulo SIAT (src/lib/siat).
 * `registrarVenta` confirma localmente la venta (factura + detalle + stock + caja) y, si el documento es
 * FACTURA (no nota de venta), llama aquí. La numeración F-xxxxxx, CUF, XML y recepción las asigna SIAT
 * (src/lib/siat/emision.ts). Si falla, la factura queda en PENDIENTE_SIAT y se reintenta con el mismo punto.
 */
import { emitirFactura } from "@/lib/siat/emision";

export type ResultadoEmisionSiat = { emitida: boolean; estado: string; mensaje?: string; cuf?: string; offline?: boolean };

export async function emitirFacturaSiat(idFactura: number, o: { idUsuario?: number | null; pv?: number | null; req?: Request } = {}): Promise<ResultadoEmisionSiat> {
  try {
    const r = await emitirFactura(idFactura, o);
    return r.success
      ? { emitida: true, estado: r.estado_siat ?? "EMITIDA", cuf: r.cuf, offline: r.offline }
      : { emitida: false, estado: "PENDIENTE_SIAT", mensaje: r.error };
  } catch (e) {
    return { emitida: false, estado: "PENDIENTE_SIAT", mensaje: e instanceof Error ? e.message : "Error de emisión SIAT" };
  }
}
