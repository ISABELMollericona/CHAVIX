import { con } from "@/lib/ventas/api";
import { reenviarRechazadas } from "@/lib/siat/reenviar-rechazadas";

export const maxDuration = 300;

export const POST = con("impuestos|ventas_facturacion", "crear", async (a, req) =>
  Response.json(await reenviarRechazadas({ idUsuario: a.usuario.id, req })));
