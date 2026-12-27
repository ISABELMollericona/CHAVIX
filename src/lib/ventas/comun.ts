import { sql } from "drizzle-orm";
import type { Tx } from "@/db/tx";
import { NextResponse } from "next/server";

/** Sucursal del selector (1 con multisucursal apagado). */
export { sucursalActiva as sucursalActual } from "@/lib/nucleo/sucursal-activa";

export class VentaError extends Error {
  constructor(message: string, public status = 422, public code?: string, public extra: object = {}) { super(message); }
}

export const bad = (message: string, status = 422, extra: object = {}) =>
  NextResponse.json({ success: false, message, ...extra }, { status });

export async function cuerpo(req: Request): Promise<Record<string, any>> { // eslint-disable-line @typescript-eslint/no-explicit-any
  try { return (await req.json()) ?? {}; } catch { return {}; }
}

export const n = (v: unknown, d = 0) => { const x = Number(v); return Number.isFinite(x) ? x : d; };
export const r2 = (x: number) => Math.round((x + Number.EPSILON) * 100) / 100;

export function manejarVenta(e: unknown) {
  if (e instanceof VentaError) return bad(e.message, e.status, { code: e.code, ...e.extra });
  const m = e as { status?: number; message?: string; contexto?: object };
  if (e instanceof Error && e.name === "Error" && typeof m.status === "number") return bad(m.message ?? "Error", m.status, { contexto: m.contexto });
  console.error(e);
  return bad("Error interno del servidor", 500);
}

/** Port de App\Support\Contador::siguiente: fila de `configuraciones` bloqueada FOR UPDATE; dentro de la transacción. */
export async function siguienteContador(tx: Tx, clave: string, mayorUsado: () => Promise<number>): Promise<number> {
  await tx.execute(sql`INSERT INTO configuraciones (clave, valor, tipo, grupo, descripcion) VALUES (${clave}, '0', 'numero', 'sistema', 'Correlativo (último número usado)') ON CONFLICT (clave) DO NOTHING`);
  const r = (await tx.execute(sql`SELECT valor FROM configuraciones WHERE clave = ${clave} FOR UPDATE`)) as unknown as { rows: { valor: string }[] };
  const sig = Math.max(n(r.rows[0]?.valor), await mayorUsado()) + 1;
  await tx.execute(sql`UPDATE configuraciones SET valor = ${String(sig)}, updated_at = now() WHERE clave = ${clave}`);
  return sig;
}

export async function configValor(tx: Tx, clave: string, def = ""): Promise<string> {
  const r = (await tx.execute(sql`SELECT valor FROM configuraciones WHERE clave = ${clave}`)) as unknown as { rows: { valor: string | null }[] };
  return r.rows[0]?.valor ?? def;
}

// ── TipoDocumentoService ──
export const TIPOS_DOCUMENTO: Record<string, { nombre: string; descripcion: string; caracteres_permitidos: string; longitud_minima: number; longitud_maxima: number; pattern: RegExp }> = {
  CI: { nombre: "Cédula de Identidad", descripcion: "Documento nacional de identidad", caracteres_permitidos: "Numérico (solo dígitos)", longitud_minima: 7, longitud_maxima: 10, pattern: /^[0-9]{7,10}$/ },
  CEX: { nombre: "Cédula de Identidad de Extranjero", descripcion: "Documento de identificación para extranjeros", caracteres_permitidos: "Alfanumérico (letras, números y guion)", longitud_minima: 3, longitud_maxima: 20, pattern: /^[A-Za-z0-9-]{3,20}$/ },
  NIT: { nombre: "Número de Identificación Tributaria", descripcion: "Identificación fiscal/tributaria", caracteres_permitidos: "Numérico", longitud_minima: 7, longitud_maxima: 13, pattern: /^[0-9]{7,13}$/ },
  PAS: { nombre: "Pasaporte", descripcion: "Documento de viaje internacional", caracteres_permitidos: "Alfanumérico", longitud_minima: 5, longitud_maxima: 20, pattern: /^[A-Za-z0-9]{5,20}$/ },
  OD: { nombre: "Otro Documento de Identidad", descripcion: "Otro tipo de documento de identificación", caracteres_permitidos: "Alfanumérico", longitud_minima: 1, longitud_maxima: 15, pattern: /^[A-Z0-9-]{1,15}$/ },
};

export function validarDocumento(tipo: string, numero: string) {
  const errores: string[] = [];
  const r = TIPOS_DOCUMENTO[tipo];
  if (!r) return { valido: false, errores: [`Tipo de documento '${tipo}' no válido`] };
  const num = (numero ?? "").trim();
  if (num.length < r.longitud_minima) errores.push(`El documento debe tener mínimo ${r.longitud_minima} caracteres`);
  if (num.length > r.longitud_maxima) errores.push(`El documento debe tener máximo ${r.longitud_maxima} caracteres`);
  if (!r.pattern.test(num)) errores.push(`El formato del documento no es válido. Caracteres permitidos: ${r.caracteres_permitidos}`);
  return { valido: errores.length === 0, errores };
}
export const opcionesTipoDocumento = () => Object.fromEntries(Object.entries(TIPOS_DOCUMENTO).map(([k, v]) => [k, `${k} - ${v.nombre}`]));
