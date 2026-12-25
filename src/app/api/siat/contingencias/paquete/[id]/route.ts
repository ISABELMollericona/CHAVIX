import { con } from "@/lib/ventas/api";

export const maxDuration = 60;

import { inactivarPaquete, facturasPaquete } from "@/lib/siat/paquetes";
export const GET = con<{ id: string }>("impuestos|ventas_facturacion", "ver", async (_a, _r, p) => ({ success: true, data: await facturasPaquete(Number(p.id)) }));
export const PATCH = con<{ id: string }>("impuestos|ventas_facturacion", "eliminar", async (a, _r, p) => Response.json(await inactivarPaquete(Number(p.id), a.usuario.id)));
