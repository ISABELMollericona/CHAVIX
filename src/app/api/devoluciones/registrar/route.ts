import { con } from "@/lib/ventas/api";
import { registrarSimple } from "@/lib/ventas/devoluciones";
import { cuerpo } from "@/lib/ventas/comun";
import { auditar } from "@/lib/nucleo/auditar";
export const POST = con("ventas_devoluciones", "editar", async (a, req) => {
  const d = await registrarSimple((await cuerpo(req)) as never, a.usuario.id);
  await auditar({ req, idUsuario: a.usuario.id, modulo: "ventas_devoluciones", tabla: "devoluciones_ventas", registroId: d.id, operacion: "REGISTRAR_DEVOLUCION", accion: "CREATE", despues: { id_factura: d.idFactura, id_producto: d.idProducto, cantidad: d.cantidad } });
  return Response.json({ success: true, message: "Devolución registrada correctamente", data: d }, { status: 201 });
});
