import { NextResponse } from "next/server";
import { autorizar, type Autorizado } from "@/lib/auth/guard";

export const hoy = () => new Date(Date.now() - 4 * 3600_000).toISOString().slice(0, 10);
export const inicioMes = () => { const d = new Date(); return new Date(Date.UTC(d.getFullYear(), d.getMonth(), 1)).toISOString().slice(0, 10); };
export const sumaMeses = (n: number) => { const d = new Date(); d.setMonth(d.getMonth() + n); return d.toISOString().slice(0, 10); };
export const r2 = (n: unknown) => Math.round((Number(n) || 0) * 100) / 100;
export const n = (v: unknown) => Number(v) || 0;
export const str = (v: unknown) => (v === undefined || v === null || v === "" ? null : String(v));

/** Agrega una nota sin pisar las anteriores; si viene vacía, se conserva lo que había. */
export const sumarNota = (antes: string | null, etapa: string, nota: unknown) => {
  const t = String(nota ?? "").trim();
  return t ? [antes, `${etapa}: ${t}`].filter(Boolean).join("\n") : antes;
};

export async function cuerpo(req: Request): Promise<Record<string, unknown>> {
  try { return (await req.json()) ?? {}; } catch { return {}; }
}
export const q = (req: Request) => new URL(req.url).searchParams;

/** Traduce los errores de PostgreSQL más comunes. */
export function mensajeBase(e: unknown): string | null {
  const x = e as { code?: string; cause?: { code?: string } };
  const c = x?.cause?.code ?? x?.code;
  if (c === "22001") return "Un texto es demasiado largo para su campo";
  if (c === "22003") return "Un monto es demasiado grande";
  if (c === "22007" || c === "22008") return "Alguna fecha no es válida";
  if (c === "23505") return "Ya existe un registro con ese mismo número o código";
  return null;
}

/** Ejecuta un handler tras autorizar. `modulo` admite "a|b". */
export async function conAcceso(modulo: string, accion: string, fn: (a: Autorizado) => Promise<Response>): Promise<Response> {
  const r = await autorizar(modulo, accion);
  if ("res" in r) return r.res;
  try { return await fn(r.ok); } catch (e) {
    console.error(e);
    const m = mensajeBase(e);
    return NextResponse.json({ success: false, message: m ?? "No se pudo completar la operación. Revise los datos e intente de nuevo." }, { status: m ? 422 : 500 });
  }
}
export const json = (d: unknown, status = 200) => NextResponse.json(d, { status });
export const err = (message: string, status = 422, key: "message" | "error" = "message") =>
  NextResponse.json({ success: false, [key]: message }, { status });

/** Paginación estilo Laravel (data, current_page, last_page, per_page, total). */
export function pagina(p: URLSearchParams, porPagina = 20) {
  const page = Math.max(1, parseInt(p.get("page") ?? "1") || 1);
  return { page, limit: porPagina, offset: (page - 1) * porPagina };
}
export const envolver = <T,>(data: T[], page: number, per: number, total: number) =>
  ({ data, current_page: page, per_page: per, total, last_page: Math.max(1, Math.ceil(total / per)) });

/** Equivale a autorizarPermisoConFallback: usa `nueva` si existe en la matriz de permisos, si no `respaldo`. */
export async function conAccesoFb(modulo: string, nueva: string, respaldo: string, fn: (a: Autorizado) => Promise<Response>): Promise<Response> {
  const { db } = await import("@/db");
  const { sql } = await import("drizzle-orm");
  let existe = false;
  try {
    const r = await db.execute(sql`SELECT 1 FROM permisos p JOIN modulos m ON m.id = p.id_modulo
      WHERE p.accion = ${nueva} AND p.estado = 1 AND m.slug = ${modulo} AND m.estado = 1 LIMIT 1`);
    existe = r.rows.length > 0;
  } catch { existe = false; }
  return conAcceso(modulo, existe ? nueva : respaldo, fn);
}
