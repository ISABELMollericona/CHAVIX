import { con } from "@/lib/ventas/api";
import { registrarVenta } from "@/lib/ventas/venta";
import { cuerpo } from "@/lib/ventas/comun";

export const maxDuration = 90;
/**
 * POST /api/ventas/emitir — equivalente a /api/facturas/emitir (FacturasController::emitirFactura).
 * Registra la venta localmente (factura, detalle, stock, caja) y delega la emisión fiscal a src/lib/siat
 * mediante src/lib/ventas/integracion-siat.ts.
 */
export const POST = con("ventas_facturacion", "crear", async (a, req) => {
  const d = await cuerpo(req);
  const r = await registrarVenta(d as never, { id: a.usuario.id, puedeDescuentoEspecial: a.can("ventas_facturacion", "descuento_especial") }, req);
  const base = { success: true, factura_id: r.factura_id, numero_factura: r.numero_factura, estado_local: "CREADA", tipo_documento: r.tipo_documento, redirect: `/factura/imprimir/${r.factura_id}` };
  if (r.tipo_documento === "nota_venta") return { ...base, message: "Nota de venta registrada correctamente" };
  return { ...base, message: r.siat?.emitida ? "Factura emitida correctamente" : "Venta registrada; la factura quedó pendiente de emisión SIAT", siat: r.siat };
});
