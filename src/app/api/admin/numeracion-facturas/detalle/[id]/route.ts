import { NextResponse } from "next/server";
import { guardaPanelOculto } from "@/lib/comunes/guard-oculto";
import { detalle } from "@/lib/comunes/numeracion-admin";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const a = await guardaPanelOculto(req); if ("res" in a) return a.res;
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id < 1) return NextResponse.json({ message: "No encontrado" }, { status: 404 });
  const d = await detalle(id);
  return d ? NextResponse.json(d) : NextResponse.json({ success: false, message: "Factura no encontrada." }, { status: 404 });
}
