import { NextResponse } from "next/server";
import { autorizar } from "@/lib/auth/guard";
import { paginar } from "@/lib/nucleo/auditoria";

export async function GET(req: Request) {
  const a = await autorizar("administracion_auditoria", "ver");
  if ("res" in a) return a.res;
  const sp = new URL(req.url).searchParams;
  const g = (k: string) => sp.get(k);
  const page = Math.max(Number(g("page") ?? 1) || 1, 1);
  return NextResponse.json(await paginar({ id_usuario: g("id_usuario"), modulo: g("modulo"), accion: g("accion"), fecha_desde: g("fecha_desde"), fecha_hasta: g("fecha_hasta") }, page, 100));
}
