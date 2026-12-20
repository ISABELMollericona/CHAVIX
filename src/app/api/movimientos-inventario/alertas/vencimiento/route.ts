import { NextResponse } from "next/server";
import { alertasVencimiento } from "@/lib/inventario/movimientos";
import { usuarioActual } from "@/lib/inventario/acceso";
import { manejar } from "@/lib/inventario/http";

export async function GET() {
  try { return NextResponse.json(await alertasVencimiento((await usuarioActual())?.sucursalId, 30)); } catch (e) { return manejar(e); }
}
