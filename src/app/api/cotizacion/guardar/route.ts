import { con } from "@/lib/ventas/api";
import { guardar } from "@/lib/ventas/cotizaciones";
import { cuerpo } from "@/lib/ventas/comun";
import { auditar } from "@/lib/nucleo/auditar";
export const POST = con("ventas_cotizacion", "crear", async (a, req) => {
  const r = await guardar(await cuerpo(req), a.usuario.id);
  await auditar({ req, idUsuario: a.usuario.id, modulo: "ventas_cotizacion", tabla: "cotizaciones", registroId: r.id, operacion: "CREAR_COTIZACION", accion: "CREATE", despues: { nro_cotizacion: r.nro_cotizacion, total: r.total, items: r.items } });
  return { success: true, message: "Cotización guardada exitosamente.", id: r.id, nro_cotizacion: r.nro_cotizacion };
});
