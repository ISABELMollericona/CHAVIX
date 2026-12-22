import { NextResponse } from "next/server";
import { usuarioActual } from "@/lib/inventario/acceso";
import { manejar } from "@/lib/inventario/http";
import { diagnosticoOrigen } from "@/lib/inventario/panel-stock";

export async function GET() {
  try { return NextResponse.json(await diagnosticoOrigen((await usuarioActual())?.sucursalId ?? 1)); } catch (e) { return manejar(e); }
}
