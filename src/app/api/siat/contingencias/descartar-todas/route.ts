import { con } from "@/lib/ventas/api";
import { descartarAvisos } from "@/lib/siat/avisos";

/** Botón "Descartar" de la campana: marca como leídos todos los avisos activos del usuario. */
export const POST = con(null, "ver", async ({ usuario }) => {
  await descartarAvisos(usuario.id);
  return { success: true };
});
