import { con } from "@/lib/ventas/api";
import { listar } from "@/lib/ventas/cotizaciones";
export const GET = con("ventas_cotizacion", "ver", async (_a, req) => listar(new URL(req.url).searchParams.get("buscar")));
