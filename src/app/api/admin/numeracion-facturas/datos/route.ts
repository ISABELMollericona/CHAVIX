import { NextResponse } from "next/server";
import { guardaPanelOculto } from "@/lib/comunes/guard-oculto";
import { datos } from "@/lib/comunes/numeracion-admin";

export async function GET(req: Request) {
  const a = await guardaPanelOculto(req); if ("res" in a) return a.res;
  const p = new URL(req.url).searchParams;
  const tipo = p.get("tipo") ?? undefined;
  const pp = Number(p.get("por_pagina") ?? 25);
  try {
    return NextResponse.json(await datos({
      q: p.get("q")?.slice(0, 80) || undefined, estado: p.get("estado")?.slice(0, 30) || undefined, estado_siat: p.get("estado_siat")?.slice(0, 30) || undefined,
      desde: p.get("desde") || undefined, hasta: p.get("hasta") || undefined, tipo: tipo === "factura" || tipo === "nota" ? tipo : undefined,
      solo_editables: ["1", "true"].includes(p.get("solo_editables") ?? ""), pagina: Math.max(1, Number(p.get("pagina") ?? 1) || 1),
      por_pagina: Math.min(100, Math.max(10, Number.isFinite(pp) ? pp : 25)),
    }));
  } catch (e) { return NextResponse.json({ success: false, message: (e as Error).message }, { status: 500 }); }
}
