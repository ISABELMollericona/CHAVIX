import { con } from "@/lib/ventas/api";
import { listar, registrar } from "@/lib/ventas/devoluciones";
import { cuerpo } from "@/lib/ventas/comun";
import { auditar } from "@/lib/nucleo/auditar";
export const GET = con("ventas_devoluciones", "ver", async (_a, req) => {
  const q = new URL(req.url).searchParams;
  return listar({ estado: q.get("estado"), fecha_inicio: q.get("fecha_inicio"), fecha_fin: q.get("fecha_fin"), page: Number(q.get("page") ?? 1) });
});
export const POST = con("ventas_devoluciones", "crear", async (a, req) => {
  const creadas = await registrar((await cuerpo(req)) as never, a.usuario.id);
  for (const d of creadas) await auditar({ req, idUsuario: a.usuario.id, modulo: "ventas_devoluciones", tabla: "devoluciones_ventas", registroId: d.id, operacion: "REGISTRAR_DEVOLUCION", accion: "CREATE", despues: { id_factura: d.idFactura, id_producto: d.idProducto, cantidad: d.cantidad, motivo: d.motivo } });
  return Response.json({ success: true, message: "Devoluciones registradas correctamente", data: creadas }, { status: 201 });
});
