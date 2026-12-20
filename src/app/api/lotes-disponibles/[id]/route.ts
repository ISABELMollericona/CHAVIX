import { NextResponse } from "next/server";
import { lotesDisponibles } from "@/lib/inventario/movimientos";
import { usuarioActual } from "@/lib/inventario/acceso";
import { manejar } from "@/lib/inventario/http";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  try { return NextResponse.json({ data: await lotesDisponibles(Number((await params).id), (await usuarioActual())?.sucursalId) }); } catch (e) { return manejar(e); }
}
