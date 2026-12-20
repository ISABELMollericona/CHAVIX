import { NextResponse } from "next/server";
import { autorizar } from "@/lib/auth/guard";
import { paginar } from "@/lib/nucleo/auditoria";
import { leerJson } from "@/lib/nucleo/http";

export async function POST(req: Request) {
  const a = await autorizar("administracion_auditoria", "ver");
  if ("res" in a) return a.res;
  const b = await leerJson<Record<string, string>>(req);
  const sp = new URL(req.url).searchParams;
  const page = Math.max(Number(sp.get("page") ?? b.page ?? 1) || 1, 1);
  return NextResponse.json(await paginar({ id_usuario: b.id_usuario, modulo: b.modulo, accion: b.accion, tabla: b.tabla, fecha_desde: b.fecha_desde, fecha_hasta: b.fecha_hasta }, page, 100));
}
