import { NextResponse } from "next/server";
import { lotesDisponibles } from "@/lib/inventario/movimientos";
import { usuarioActual } from "@/lib/inventario/acceso";
import { manejar } from "@/lib/inventario/http";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try { return NextResponse.json({ data: await lotesDisponibles(Number((await params).id), (await usuarioActual())?.sucursalId, new URL(req.url).searchParams.get("vencidos") === "1") }); } catch (e) { return manejar(e); }
}
