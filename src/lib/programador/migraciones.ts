import { neon } from "@neondatabase/serverless";
import "@/db"; // reintentos de conexión de Neon
import { MIGRACIONES, rechazo } from "@/migraciones";

const conexion = () => neon(process.env.DATABASE_URL!);
const TABLA = "programador_migraciones";

/** Quita del mensaje cualquier cadena de conexión antes de mostrarlo. */
export const mensajeSeguro = (e: unknown) =>
  String((e as Error)?.message ?? e).replace(/postgres(ql)?:\/\/\S+/gi, "[conexión oculta]").slice(0, 400);

export async function estado() {
  const sql = conexion();
  const [{ base, hay }] = (await sql.query(`SELECT current_database() AS base, to_regclass('${TABLA}') IS NOT NULL AS hay`)) as { base: string; hay: boolean }[];
  const filas = hay
    ? ((await sql.query(`SELECT id, to_char(aplicada_en AT TIME ZONE 'America/La_Paz', 'DD/MM/YYYY HH24:MI') AS fecha FROM ${TABLA}`)) as { id: string; fecha: string }[])
    : [];
  const hechas = new Map(filas.map((f) => [f.id, f.fecha]));
  return {
    base,
    pendientes: MIGRACIONES.filter((m) => !hechas.has(m.id)).map((m) => ({ id: m.id, nombre: m.nombre, sentencias: m.sentencias, rechazo: rechazo(m) })),
    aplicadas: MIGRACIONES.filter((m) => hechas.has(m.id)).map((m) => ({ id: m.id, nombre: m.nombre, fecha: hechas.get(m.id)! })),
  };
}

export type Resultado = { id: string; ok: boolean; mensaje: string };

/**
 * Aplica las pendientes que el dueño confirmó. Cada una va en su propia transacción junto con su registro:
 * o entra completa o no entra. El registro va primero, así dos clics a la vez no la ejecutan dos veces.
 */
export async function aplicar(ids: string[], usuario: string): Promise<{ error: string } | { resultados: Resultado[] }> {
  const sql = conexion();
  await sql.query(`CREATE TABLE IF NOT EXISTS ${TABLA} (id text PRIMARY KEY, nombre text NOT NULL, usuario text, aplicada_en timestamptz NOT NULL DEFAULT now())`);
  const { pendientes } = await estado();
  if (!pendientes.length) return { error: "No hay migraciones pendientes." };
  if (pendientes.map((p) => p.id).join() !== ids.join()) return { error: "La lista de pendientes cambió. Revísala y confirma otra vez." };
  const mala = pendientes.find((p) => p.rechazo);
  if (mala) return { error: `No se aplicó nada: "${mala.id}" ${mala.rechazo}.` };

  const resultados: Resultado[] = [];
  for (const m of pendientes) {
    try {
      await sql.transaction([
        sql.query(`INSERT INTO ${TABLA} (id, nombre, usuario) VALUES ($1, $2, $3)`, [m.id, m.nombre, usuario]),
        ...m.sentencias.map((s) => sql.query(s)),
      ]);
      resultados.push({ id: m.id, ok: true, mensaje: "Aplicada" });
    } catch (e) {
      resultados.push({ id: m.id, ok: false, mensaje: mensajeSeguro(e) });
      break; // las siguientes pueden depender de esta
    }
  }
  return { resultados };
}
