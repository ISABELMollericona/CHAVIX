import { con } from "@/lib/ventas/api";
import { buscar } from "@/lib/ventas/clientes";
export const GET = con("ventas_facturacion|ventas_cotizacion|ventas_notacredito_debito|ventas_clientes", "ver", async (_a, req) => buscar(new URL(req.url).searchParams.get("q") ?? ""));
