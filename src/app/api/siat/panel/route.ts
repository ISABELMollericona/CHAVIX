import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { siatConfig } from "@/db/schema";
import { ambienteOrNull } from "@/lib/siat/config";
import { con } from "@/lib/ventas/api";

export const maxDuration = 30;

const fmt = (d: Date) => new Intl.DateTimeFormat("es-BO", { timeZone: "America/La_Paz", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }).format(d);

/** Estado de CUIS/CUFD para el aside (solo lectura de BD; no llama al SIN ni renueva nada). */
export const GET = con(null, "ver", async () => {
  const amb = ambienteOrNull();
  const conds = [eq(siatConfig.activo, true)];
  if (amb) conds.push(eq(siatConfig.codigoAmbiente, amb));
  const [f] = await db.select().from(siatConfig).where(and(...conds)).orderBy(desc(siatConfig.id)).limit(1);
  const ahora = Date.now();
  const cuis = f?.cuis && f.fechaVigenciaCuis ? (() => {
    const ms = f.fechaVigenciaCuis!.getTime() - ahora, dias = Math.floor(ms / 86_400_000);
    return { codigo: f.cuis, vigente: ms > 0, alerta: ms > 0 && dias <= 7, dias_restantes: Math.max(dias, 0), fecha_vigencia: fmt(f.fechaVigenciaCuis!) };
  })() : null;
  const cufd = f?.cufd && f.fechaVigenciaCufd ? (() => {
    const ms = f.fechaVigenciaCufd!.getTime() - ahora, min = Math.floor(ms / 60_000);
    return { codigo: f.cufd, vigente: ms > 0, alerta: ms > 0 && min <= 120, horas_restantes: Math.max(Math.floor(min / 60), 0), minutos_restantes: Math.max(min, 0), fecha_vigencia: fmt(f.fechaVigenciaCufd!) };
  })() : null;
  return { success: true, ambiente: amb, cuis, cufd, timestamp: fmt(new Date(ahora)) };
});
