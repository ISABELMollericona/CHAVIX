import { aLaPaz } from "@/lib/siat/tiempo";
import { NextResponse } from "next/server";

/** Respuesta 422 con el formato de validación de Laravel. */
export function validacion(errors: Record<string, string[]>, message?: string) {
  const primero = Object.values(errors)[0]?.[0] ?? "Datos inválidos.";
  return NextResponse.json({ message: message ?? primero, errors }, { status: 422 });
}

export async function leerJson<T = Record<string, unknown>>(req: Request): Promise<T> {
  try {
    const ct = req.headers.get("content-type") ?? "";
    if (ct.includes("application/json")) return (await req.json()) as T;
    if (ct.includes("form")) return Object.fromEntries((await req.formData()).entries()) as T;
    const txt = await req.text();
    return (txt ? JSON.parse(txt) : {}) as T;
  } catch {
    return {} as T;
  }
}

export const fmtFecha = (d?: Date | string | null, conHora = true) => {
  if (!d) return null;
  const x = aLaPaz(typeof d === "string" ? new Date(d) : d); // hora de Bolivia: por eso los getters UTC
  const p = (n: number) => String(n).padStart(2, "0");
  const base = `${p(x.getUTCDate())}/${p(x.getUTCMonth() + 1)}/${x.getUTCFullYear()}`;
  return conHora ? `${base} ${p(x.getUTCHours())}:${p(x.getUTCMinutes())}` : base;
};

export const filled = (v: unknown) => v !== undefined && v !== null && String(v).trim() !== "";
