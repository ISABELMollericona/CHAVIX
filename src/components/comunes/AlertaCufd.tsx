import { and, desc, eq, gte } from "drizzle-orm";
import { connection } from "next/server";
import { db } from "@/db";
import { siatConfig, siatCufdRenovaciones } from "@/db/schema";
import { cargarCredenciales } from "@/lib/siat/credenciales-bd";
import { filaConfig, renovarCufd } from "@/lib/siat/credenciales";
import { ambienteOrNull } from "@/lib/siat/config";
import { estaFueraDeLinea } from "@/lib/siat/modo-emision";
import { obtenerConfig } from "@/lib/nucleo/configuraciones";
import AlertaCufdBarra from "./AlertaCufdBarra";

/**
 * Banner de CUFD de layout/header.blade.php: si el CUFD del punto de venta activo vence en 30 min o menos,
 * intenta renovarlo solo (un intento cada 5 min) y muestra el aviso rojo únicamente si no se puede.
 */
async function revisar(): Promise<{ mensaje: string; pv?: number } | null> {
  await cargarCredenciales();
  const amb = ambienteOrNull();
  // Sin ambiente elegido no es un fallo del sistema: se avisa sin registrar un error.
  if (!amb) return { mensaje: "Falta elegir el ambiente SIAT en Configuraciones → Servicios SIAT." };
  const nombre = amb === 1 ? "producción" : "pruebas";
  let pv = Number((await filaConfig())?.codigoPuntoVenta ?? (await obtenerConfig("siat_codigo_punto_venta", "0")));
  if (pv !== 1) pv = 0;
  const fila = await filaConfig(pv);
  if (!fila) {
    const filas = await db.select().from(siatConfig).where(eq(siatConfig.codigoPuntoVenta, String(pv))).orderBy(desc(siatConfig.id));
    const mismo = filas.find((f) => f.codigoAmbiente === amb);
    const otro = filas.find((f) => f.codigoAmbiente !== amb && f.cuis?.trim());
    if (mismo) return { mensaje: `PV ${pv} tiene configuración en ${nombre}, pero está desactivado.${mismo.cuis?.trim() ? " Su CUIS está guardado, pero el PV debe estar activo para usarlo." : ""}` };
    if (otro) return { mensaje: `PV ${pv} sí tiene CUIS guardado en ${otro.codigoAmbiente === 1 ? "producción" : "pruebas"} (ambiente ${otro.codigoAmbiente}), pero el ambiente activo es ${nombre} (ambiente ${amb}). Los CUIS no se comparten entre ambientes.` };
    return { mensaje: `PV ${pv} no tiene configuración SIAT en el ambiente activo de ${nombre}.` };
  }
  if (!fila.cuis?.trim()) return { mensaje: `PV ${pv} tiene configuración activa en ${nombre}, pero no tiene CUIS guardado.` };
  if (!fila.fechaVigenciaCuis) return { mensaje: `PV ${pv} tiene CUIS guardado en ${nombre}, pero no tiene fecha de vigencia registrada en la BD.` };
  if (fila.fechaVigenciaCuis.getTime() < Date.now())
    return { mensaje: `El CUIS de PV ${pv} sí está guardado en ${nombre}, pero venció el ${fila.fechaVigenciaCuis.toLocaleString("es-BO", { timeZone: "America/La_Paz" })}.` };
  if (fila.cufd?.trim() && (fila.fechaVigenciaCufd?.getTime() ?? 0) - Date.now() > 30 * 60_000) return null;
  if (await estaFueraDeLinea()) return null; // en contingencia el CUFD queda congelado: no se renueva

  const [fallo] = await db.select({ error: siatCufdRenovaciones.error }).from(siatCufdRenovaciones)
    .where(and(eq(siatCufdRenovaciones.codigoPuntoVenta, pv), eq(siatCufdRenovaciones.estado, "error"), gte(siatCufdRenovaciones.fechaRenovacion, new Date(Date.now() - 5 * 60_000))))
    .orderBy(desc(siatCufdRenovaciones.id)).limit(1);
  let razon = fallo?.error ?? "renovación automática fallida";
  if (!fallo) {
    try {
      const r = await renovarCufd(fila);
      if (r.success) return null;
      razon = r.mensaje;
    } catch (e) { razon = (e as Error).message; }
  }
  return { mensaje: `PV ${pv} (${nombre}): CUFD vencido o próximo a vencer; renovación fallida: ${razon}.`, pv };
}

export default async function AlertaCufd() {
  await connection();
  let alerta: { mensaje: string; pv?: number } | null;
  try { alerta = await revisar(); }
  catch (e) { console.error(e); alerta = { mensaje: "No se pudo verificar el estado SIAT del punto de venta activo." }; }
  return alerta ? <AlertaCufdBarra {...alerta} /> : null;
}
