import { con } from "@/lib/ventas/api";
import { registrar, apiCliente } from "@/lib/ventas/clientes";
import { cuerpo } from "@/lib/ventas/comun";
import { auditar } from "@/lib/nucleo/auditar";
export const POST = con("ventas_facturacion|ventas_clientes", "crear", async (a, req) => {
  const c = await registrar(await cuerpo(req));
  await auditar({ req, idUsuario: a.usuario.id, modulo: "ventas_clientes", tabla: "clientes", registroId: c.id, operacion: "CREAR_CLIENTE", accion: "CREATE", despues: apiCliente(c) });
  return Response.json({ success: true, message: "Cliente registrado exitosamente", cliente: apiCliente(c) }, { status: 201 });
});
