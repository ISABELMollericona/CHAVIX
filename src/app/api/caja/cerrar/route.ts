import { con } from "@/lib/ventas/api";
import { cerrarCaja } from "@/lib/ventas/caja";
import { cuerpo } from "@/lib/ventas/comun";
import { auditar } from "@/lib/nucleo/auditar";
export const POST = con("ventas_cajayarqueo", "editar", async (a, req) => {
  const r = await cerrarCaja(a.usuario.id, (await cuerpo(req)) as never);
  await auditar({ req, idUsuario: a.usuario.id, modulo: "ventas_cajayarqueo", tabla: "caja_sesiones", registroId: r.id, operacion: "CERRAR_CAJA", antes: r.antes, despues: r.arqueo });
  return { success: true, message: "Caja cerrada correctamente.", arqueo: r.arqueo };
});
