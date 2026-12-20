import { NextResponse } from "next/server";
import { autorizar } from "@/lib/auth/guard";
import { una } from "@/lib/nucleo/auditoria";

export async function GET(_r: Request, ctx: { params: Promise<{ id: string }> }) {
  const a = await autorizar("administracion_auditoria", "ver");
  if ("res" in a) return a.res;
  const r = await una(Number((await ctx.params).id));
  return r ? NextResponse.json(r) : NextResponse.json({ success: false, message: "Registro no encontrado" }, { status: 404 });
}
