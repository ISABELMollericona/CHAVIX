import { con } from "@/lib/ventas/api";

export const maxDuration = 60;

import { autorizarAdmin } from "@/lib/auth/guard";
import { NextResponse } from "next/server";
import { verificarComunicacion } from "@/lib/siat/operaciones-soap";
export async function POST() {
  const a = await autorizarAdmin(); if ("res" in a) return a.res;
  try { return NextResponse.json({ success: true, resultado: await verificarComunicacion() }); }
  catch (e) { return NextResponse.json({ success: false, message: (e as Error).message }, { status: 502 }); }
}
