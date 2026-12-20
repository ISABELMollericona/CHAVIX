import { con } from "@/lib/ventas/api";
import { buscarPorCi } from "@/lib/ventas/clientes";
import { cuerpo } from "@/lib/ventas/comun";
export const POST = con("ventas_facturacion|ventas_cotizacion|ventas_notacredito_debito|ventas_clientes", "ver", async (_a, req) => { const d = await cuerpo(req); return buscarPorCi(String(d.nit_ci ?? ""), d.tipo_documento); });
