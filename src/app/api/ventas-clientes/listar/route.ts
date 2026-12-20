import { con } from "@/lib/ventas/api";
import { listar } from "@/lib/ventas/clientes";
export const GET = con("ventas_clientes|ventas_facturacion|ventas_cotizacion|ventas_notacredito_debito", "ver", async (_a, req) => { const q = new URL(req.url).searchParams; return { success: true, clientes: await listar({ columna: q.get("columna"), buscar: q.get("buscar"), estado: q.get("estado") }) }; });
