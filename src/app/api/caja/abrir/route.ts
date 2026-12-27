import { con } from "@/lib/ventas/api";
import { abrirCaja } from "@/lib/ventas/caja";
import { cuerpo, sucursalActual } from "@/lib/ventas/comun";
import { auditar } from "@/lib/nucleo/auditar";
export const POST = con("ventas_cajayarqueo", "crear", async (a, req) => {
  const s = await abrirCaja(a.usuario.id, (await cuerpo(req)) as never, await sucursalActual());
  await auditar({ req, idUsuario: a.usuario.id, modulo: "ventas_cajayarqueo", tabla: "caja_sesiones", registroId: s.id, operacion: "ABRIR_CAJA", accion: "CREATE", despues: { monto_apertura: s.montoApertura, efectivo_apertura: s.efectivoApertura, banco_qr_apertura: s.bancoQrApertura } });
  return { success: true, message: "Caja abierta correctamente.", sesion: s };
});
