import { obtenerConfig } from "@/lib/nucleo/configuraciones";

/** Código que el sistema ponía solo en cada producto: no cuenta como código propio. */
const DE_FABRICA = "4772100";

/** El que se escribió en Configuraciones; vacío si no hay ninguno. */
export const actividadConfigurada = async () => String((await obtenerConfig("actividad_economica", "")) ?? "").trim();

/** Código propio de un producto, o null si debe usar el de Configuraciones. */
export const actividadPropia = (v: unknown) => {
  const c = String(v ?? "").trim();
  return c && c !== DE_FABRICA ? c : null;
};

export const MENSAJE_ACTIVIDAD = "El código de actividad económica solo lleva números (hasta 20). No se guardó nada.";
export const actividadValida = (v: string) => /^\d{0,20}$/.test(v.trim());
