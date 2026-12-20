import { con } from "@/lib/ventas/api";
import { clientesPanel } from "@/lib/ventas/cotizaciones";
export const GET = con("ventas_cotizacion", "ver", async () => clientesPanel());
