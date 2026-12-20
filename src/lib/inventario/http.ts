import { NextResponse } from "next/server";
import { HttpError } from "./acceso";
import { StockException } from "./stock";

export const ok = (data: object = {}, status = 200) => NextResponse.json({ success: true, ...data }, { status });
export const fail = (message: string, status = 422, extra: object = {}) =>
  NextResponse.json({ success: false, message, ...extra }, { status });

export function manejar(e: unknown) {
  if (e instanceof HttpError) return fail(e.message, e.status, e.extra);
  if (e instanceof StockException) return fail(e.message, e.status, { contexto: e.contexto });
  console.error(e);
  return fail("Error interno del servidor", 500);
}

export async function cuerpo(req: Request): Promise<Record<string, unknown>> {
  try { return (await req.json()) ?? {}; } catch { return {}; }
}
export const bool = (v: unknown) => v === true || v === 1 || v === "1" || v === "true" || v === "on" || v === "ACTIVO";
export const num = (v: unknown) => (v === null || v === undefined || v === "" ? null : Number(v));
