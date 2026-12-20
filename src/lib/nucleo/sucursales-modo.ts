import { eq } from "drizzle-orm";
import { db } from "@/db";
import { configuraciones } from "@/db/schema";

/**
 * Modo multisucursal. En el original lo enciende un panel remoto (licencia); aquí se activa con la
 * variable de entorno MULTISUCURSAL=1 o la configuración `multisucursal_habilitado` = 1.
 */
export async function multisucursalHabilitado(): Promise<boolean> {
  if (process.env.MULTISUCURSAL === "1") return true;
  try {
    const [c] = await db.select({ v: configuraciones.valor }).from(configuraciones).where(eq(configuraciones.clave, "multisucursal_habilitado"));
    return c?.v === "1";
  } catch {
    return false;
  }
}

export const CFG_MODO_ACCESO = "multisucursal_modo_acceso";
export const PRINCIPAL = 1;
