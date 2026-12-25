import { con } from "@/lib/ventas/api";
import { cuerpo } from "@/lib/ventas/comun";
import { descartarAvisos } from "@/lib/siat/avisos";

/** Descarta un solo aviso de la campana. */
export const POST = con(null, "ver", async ({ usuario }, req) => {
  const tipo = String((await cuerpo(req)).tipo ?? "");
  await descartarAvisos(usuario.id, tipo);
  return { success: true };
});
