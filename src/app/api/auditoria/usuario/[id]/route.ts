import { NextResponse } from "next/server";
import { autorizar } from "@/lib/auth/guard";
import { paginar } from "@/lib/nucleo/auditoria";

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const a = await autorizar("administracion_auditoria", "ver");
  if ("res" in a) return a.res;
  const page = Math.max(Number(new URL(req.url).searchParams.get("page") ?? 1) || 1, 1);
  return NextResponse.json(await paginar({ id_usuario: (await ctx.params).id }, page, 50));
}
