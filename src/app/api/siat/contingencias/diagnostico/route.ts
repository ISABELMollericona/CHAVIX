import { con } from "@/lib/ventas/api";
import { ejecutar } from "@/lib/siat/solucionador";

export const maxDuration = 60;

/** Contador del icono Solucionador: diagnóstico sin reparar nada. */
export const GET = con(null, "ver", async () => {
  const r = await ejecutar(false);
  return { success: true, resumen: { hallazgos: r.hallazgos.length } };
});
