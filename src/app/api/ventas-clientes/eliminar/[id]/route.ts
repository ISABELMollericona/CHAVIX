import { con } from "@/lib/ventas/api";
import { cambiarEstado } from "@/lib/ventas/clientes";
import { auditar } from "@/lib/nucleo/auditar";
export const POST = con<{ id: string }>("ventas_clientes", "estado", async (a, req, p) => {
  const antes = await cambiarEstado(Number(p.id), "INACTIVO");
  await auditar({ req, idUsuario: a.usuario.id, modulo: "ventas_clientes", tabla: "clientes", registroId: p.id, operacion: "DESACTIVAR_CLIENTE", antes: { estado: antes.estado }, despues: { estado: "INACTIVO" } });
  return { success: true, message: "Cliente desactivado correctamente" };
});
