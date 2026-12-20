import { NextResponse } from "next/server";
import { movimientoPorId } from "@/lib/inventario/movimientos";
import { manejar } from "@/lib/inventario/http";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  try { return NextResponse.json(await movimientoPorId(Number((await params).id))); } catch (e) { return manejar(e); }
}
