import { con } from "@/lib/ventas/api";
import { cuerpo, validarDocumento } from "@/lib/ventas/comun";
export const POST = con("ventas_clientes|ventas_facturacion|ventas_cotizacion|ventas_notacredito_debito", "ver", async (_a, req) => {
  const d = await cuerpo(req);
  if (!d.tipo_documento || !d.numero_documento) return Response.json({ success: false, message: "tipo_documento y numero_documento son obligatorios" }, { status: 422 });
  const v = validarDocumento(String(d.tipo_documento), String(d.numero_documento));
  return { success: v.valido, valido: v.valido, errores: v.errores };
});
