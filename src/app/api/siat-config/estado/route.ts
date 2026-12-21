import { con } from "@/lib/ventas/api";

export const maxDuration = 60;

import { cargarCredenciales } from "@/lib/siat/credenciales-bd";
import { autorizarAdmin } from "@/lib/auth/guard";
import { NextResponse } from "next/server";
import { token, nitEnv, codigoSistema, ambienteOrNull, modalidad, SERVICIOS, endpoint } from "@/lib/siat/config";
export async function GET() {
  const a = await autorizarAdmin(); if ("res" in a) return a.res;
  await cargarCredenciales(true);
  const urls: Record<string, boolean> = {};
  for (const s of Object.keys(SERVICIOS)) { try { endpoint(s as keyof typeof SERVICIOS); urls[s] = true; } catch { urls[s] = false; } }
  return NextResponse.json({ success: true, token: !!token(), nit: !!nitEnv(), codigo_sistema: !!codigoSistema(), ambiente: ambienteOrNull(), modalidad: modalidad(), servicios: urls,
    nota: "Las credenciales se configuran en Configuraciones → Servicios SIAT." });
}
