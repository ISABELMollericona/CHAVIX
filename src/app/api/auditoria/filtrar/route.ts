import { NextResponse } from "next/server";
import { autorizar } from "@/lib/auth/guard";
import { paginar } from "@/lib/nucleo/auditoria";
import { leerJson } from "@/lib/nucleo/http";

export async function POST(req: Request) {
  const a = await autorizar("administracion_auditoria", "ver");
  if ("res" in a) return a.res;
  const b = await leerJson<Record<string, string>>(req);
  const sp = new URL(req.url).searchParams;
  // La vista manda los filtros en la URL (como el request() de Laravel, que une URL y cuerpo).
  const g = (k: string) => sp.get(k) ?? b[k];
  const page = Math.max(Number(g("page") ?? 1) || 1, 1);
  return NextResponse.json(await paginar({ id_usuario: g("id_usuario"), modulo: g("modulo"), accion: g("accion"), tabla: g("tabla"), fecha_desde: g("fecha_desde"), fecha_hasta: g("fecha_hasta") }, page, 100));
}
