import { q, sql } from "@/lib/siat/db";
import { vigente } from "@/lib/siat/paquetes";
import { establecerConfig, obtenerConfig } from "@/lib/nucleo/configuraciones";

/** Rechazadas que siguen sin resolver: no anuladas y sin un envío posterior aceptado. */
export const rechazadas = sql`estado_siat IN ('RECHAZADA','ERROR','ERROR_CONEXION','VALIDACION_FALLIDA','OBSERVADA') AND paquete_id IS NULL AND ${vigente}
  AND NOT EXISTS (SELECT 1 FROM siat_facturas ok WHERE ok.id_factura = siat_facturas.id_factura AND ok.estado_siat IN ('ACEPTADA','VALIDADA'))`;

/** Avisos de la campana: cuántos hay de cada tipo y la marca ("último id : cantidad") que identifica lo que se descartó. */
export async function contarAvisos() {
  const [r] = await q(sql`SELECT
    (SELECT concat(coalesce(max(id),0), ':', count(*)) FROM siat_facturas WHERE codigo_emision = 2 AND estado_general = 'pendiente' AND paquete_id IS NULL AND ${vigente}) AS facturas_pendientes,
    (SELECT concat(coalesce(max(id),0), ':', count(*)) FROM siat_facturas WHERE ${rechazadas}) AS facturas_rechazadas,
    (SELECT concat(coalesce(max(id),0), ':', count(*)) FROM siat_paquetes WHERE estado_paquete IN ('pendiente','generado')) AS paquetes_pendientes,
    (SELECT concat(coalesce(max(id),0), ':', count(*)) FROM siat_paquetes WHERE estado_paquete = 'error') AS paquetes_error`);
  const marcas = r as Record<string, string>;
  const cantidades = Object.fromEntries(Object.entries(marcas).map(([k, v]) => [k, Number(String(v).split(":")[1])]));
  return { marcas, cantidades };
}

// Lo descartado se guarda por usuario en configuraciones; si aparece algo nuevo cambia la marca y el aviso vuelve.
const clave = (idUsuario: number) => `avisos_descartados_u${idUsuario}`;

export async function leerDescartados(idUsuario: number): Promise<Record<string, string>> {
  try { return JSON.parse((await obtenerConfig(clave(idUsuario), "{}")) ?? "{}"); } catch { return {}; }
}

/** Descarta un tipo de aviso, o todos los activos si no se indica. */
export async function descartarAvisos(idUsuario: number, tipo?: string) {
  const { marcas, cantidades } = await contarAvisos();
  const tipos = tipo ? [tipo] : Object.keys(marcas);
  const nuevos = await leerDescartados(idUsuario);
  for (const t of tipos) if (cantidades[t] > 0) nuevos[t] = marcas[t];
  await establecerConfig(clave(idUsuario), JSON.stringify(nuevos), "json", "avisos", "Avisos de la campana descartados por el usuario");
}
