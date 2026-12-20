import { NextResponse } from "next/server";
import { autorizar } from "@/lib/auth/guard";
import { paginar } from "@/lib/nucleo/auditoria";

export async function GET(req: Request) {
  const a = await autorizar("administracion_auditoria", "ver");
  if ("res" in a) return a.res;
  const page = Math.max(Number(new URL(req.url).searchParams.get("page") ?? 1) || 1, 1);
  const h = new Date(); const p = (n: number) => String(n).padStart(2, "0");
  const hoy = `${h.getFullYear()}-${p(h.getMonth() + 1)}-${p(h.getDate())}`;
  return NextResponse.json(await paginar({ fecha_desde: hoy, fecha_hasta: hoy }, page, 50));
}
