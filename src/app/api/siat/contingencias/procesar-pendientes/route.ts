import { con } from "@/lib/ventas/api";
import { procesarPendientes } from "@/lib/siat/procesar-pendientes";

export const maxDuration = 300;

export const POST = con("impuestos|ventas_facturacion", "crear", async (a, req) => Response.json(await procesarPendientes({ idUsuario: a.usuario.id, req })));
