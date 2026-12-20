import { NextResponse } from "next/server";
import { lotesParaDescarte } from "@/lib/inventario/movimientos";
import { usuarioActual } from "@/lib/inventario/acceso";
import { manejar } from "@/lib/inventario/http";

export async function GET() {
  try { return NextResponse.json({ data: await lotesParaDescarte((await usuarioActual())?.sucursalId) }); } catch (e) { return manejar(e); }
}
