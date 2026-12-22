import { con } from "@/lib/ventas/api";

export const maxDuration = 60;

import { autorizarAdmin } from "@/lib/auth/guard";
import { NextResponse } from "next/server";
import { verificarComunicacion } from "@/lib/siat/operaciones-soap";
import { exigirCodigo } from "@/lib/comunes/guard-oculto";
import { cargarCredenciales } from "@/lib/siat/credenciales-bd";
import { SERVICIOS, urlDe, token, type Servicio } from "@/lib/siat/config";
export async function POST(req: Request) {
  const a = await autorizarAdmin(); if ("res" in a) return a.res;
  const { servicio } = (await req.json().catch(() => ({}))) as { servicio?: string };
  if (servicio) {
    // «Probar lectura del WSDL»: solo descarga la descripción del servicio de Pruebas; no envía operaciones.
    const sinCodigo = await exigirCodigo(a.ok.usuario.id, req); if (sinCodigo) return sinCodigo;
    await cargarCredenciales();
    if (!(servicio in SERVICIOS)) return NextResponse.json({ success: false, message: "Servicio desconocido." }, { status: 422 });
    const url = urlDe(servicio as Servicio, 2) + "?wsdl";
    try {
      const r = await fetch(url, { headers: { apikey: `TokenApi ${token()}` }, signal: AbortSignal.timeout(20000), cache: "no-store" });
      const ok = r.ok && /definitions/.test(await r.text());
      return NextResponse.json({ success: true, ok, detalle: ok ? "WSDL legible" : `El servidor respondió HTTP ${r.status} sin un WSDL` });
    } catch (e) { return NextResponse.json({ success: true, ok: false, detalle: (e as Error).message }); }
  }
  try { return NextResponse.json({ success: true, resultado: await verificarComunicacion() }); }
  catch (e) { return NextResponse.json({ success: false, message: (e as Error).message }, { status: 502 }); }
}
