import { con } from "@/lib/ventas/api";

export const maxDuration = 60;

import { verificarComunicacion } from "@/lib/siat/operaciones-soap";
import { ambienteOrNull } from "@/lib/siat/config";
import { estaFueraDeLinea, simulandoDesconexion } from "@/lib/siat/modo-emision";
export const GET = con(null, "ver", async () => {
  const t0 = Date.now();
  // Modo Inspección (simulación) y contingencia real: la cabecera debe decirlo aunque el SIN responda
  const modo = { simulacion: await simulandoDesconexion().catch(() => false), fuera_de_linea: await estaFueraDeLinea().catch(() => false) };
  try { const r = await verificarComunicacion(); return { success: true, conectado: !!r.ok, ...modo, ambiente: ambienteOrNull(), ms: Date.now() - t0, detalle: r }; }
  catch (e) { return { success: true, conectado: false, ...modo, ambiente: ambienteOrNull(), ms: Date.now() - t0, error: (e as Error).message }; }
});
