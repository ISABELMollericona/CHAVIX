import { con } from "@/lib/ventas/api";
import { guardar, apiCliente } from "@/lib/ventas/clientes";
import { cuerpo } from "@/lib/ventas/comun";
import { auditar } from "@/lib/nucleo/auditar";
export const POST = con("ventas_clientes", "ver", async (a, req) => {
  const d = await cuerpo(req);
  if (!a.can("ventas_clientes", d.id ? "editar" : "crear")) return Response.json({ success: false, message: "No tiene permiso para esta acción", codigo: "PERMISO_DENEGADO" }, { status: 403 });
  const r = await guardar(d, a.can("ventas_clientes", "estado"));
  await auditar({ req, idUsuario: a.usuario.id, modulo: "ventas_clientes", tabla: "clientes", registroId: r.cliente.id, operacion: r.nuevo ? "CREAR_CLIENTE" : "ACTUALIZAR_CLIENTE", accion: r.nuevo ? "CREATE" : "UPDATE", antes: r.antes ? apiCliente(r.antes) : undefined, despues: apiCliente(r.cliente) });
  return { success: true, message: r.nuevo ? "Cliente registrado correctamente" : "Cliente actualizado correctamente", cliente: apiCliente(r.cliente) };
});
