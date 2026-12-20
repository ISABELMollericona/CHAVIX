import { con } from "@/lib/ventas/api";

export const maxDuration = 300;

import { enviarPaquete, validarPaquete } from "@/lib/siat/paquetes";
export const POST = con<{ id: string }>("impuestos|ventas_facturacion", "editar", async (a, req, p) => Response.json(await enviarPaquete(Number(p.id), { idUsuario: a.usuario.id, req })));
export const PUT = con<{ id: string }>("impuestos|ventas_facturacion", "editar", async (a, req, p) => Response.json(await validarPaquete(Number(p.id), { idUsuario: a.usuario.id, req })));
