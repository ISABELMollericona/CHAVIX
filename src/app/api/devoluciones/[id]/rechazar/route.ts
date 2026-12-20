import { con } from "@/lib/ventas/api";
import { rechazar } from "@/lib/ventas/devoluciones";
import { cuerpo } from "@/lib/ventas/comun";
import { auditar } from "@/lib/nucleo/auditar";
export const POST = con<{ id: string }>("ventas_devoluciones", "editar", async (a, req, p) => {
  const motivo = String((await cuerpo(req)).motivo_rechazo ?? "");
  const r = await rechazar(Number(p.id), motivo, a.usuario.id);
  await auditar({ req, idUsuario: a.usuario.id, modulo: "ventas_devoluciones", tabla: "devoluciones_ventas", registroId: p.id, operacion: "RECHAZAR_DEVOLUCION", antes: { estado: r.antes.estado }, despues: { motivo_rechazo: motivo } });
  return { success: true, message: "Devolución rechazada", data: r.despues };
});
