import { con } from "@/lib/ventas/api";

export const maxDuration = 60;

import { eliminarPaquete, facturasPaquete } from "@/lib/siat/paquetes";
export const GET = con<{ id: string }>("impuestos|ventas_facturacion", "ver", async (_a, _r, p) => ({ success: true, data: await facturasPaquete(Number(p.id)) }));
export const DELETE = con<{ id: string }>("impuestos|ventas_facturacion", "eliminar", async (a, _r, p) => Response.json(await eliminarPaquete(Number(p.id), a.usuario.id)));
