import { con } from "@/lib/ventas/api";

export const maxDuration = 60;

import { verificarComunicacion } from "@/lib/siat/operaciones-soap";
import { ambienteOrNull } from "@/lib/siat/config";
export const GET = con(null, "ver", async () => {
  const t0 = Date.now();
  try { const r = await verificarComunicacion(); return { success: true, conectado: !!r.ok, ambiente: ambienteOrNull(), ms: Date.now() - t0, detalle: r }; }
  catch (e) { return { success: true, conectado: false, ambiente: ambienteOrNull(), ms: Date.now() - t0, error: (e as Error).message }; }
});
