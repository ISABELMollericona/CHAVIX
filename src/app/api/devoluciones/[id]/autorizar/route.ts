import { con } from "@/lib/ventas/api";
import { autorizar } from "@/lib/ventas/devoluciones";
import { cuerpo } from "@/lib/ventas/comun";
import { auditar } from "@/lib/nucleo/auditar";
// `autorizar` si el módulo define la acción; si no, `editar` (igual que autorizarPermisoConFallback del original).
export const POST = con<{ id: string }>("ventas_devoluciones", "ver", async (a, req, p) => {
  if (!a.can("ventas_devoluciones", "autorizar") && !a.can("ventas_devoluciones", "editar"))
    return Response.json({ success: false, message: "No tiene permiso para autorizar devoluciones", codigo: "PERMISO_DENEGADO" }, { status: 403 });
  const d = await cuerpo(req);
  const r = await autorizar(Number(p.id), { cantidad_aprobada: Number(d.cantidad_aprobada), observacion: d.observacion, metodo_devolucion: d.metodo_devolucion }, { id: a.usuario.id, esAdmin: a.usuario.esAdmin });
  await auditar({ req, idUsuario: a.usuario.id, modulo: "ventas_devoluciones", tabla: "devoluciones_ventas", registroId: p.id, operacion: "AUTORIZAR_DEVOLUCION", antes: { estado: "PENDIENTE_AUTORIZACION" }, despues: { cantidad_aprobada: r.cantidad_aprobada, id_factura: r.idFactura, id_nota_credito: r.id_nota_credito } });
  return { success: true, message: "Devolución autorizada y procesada", data: r };
});
