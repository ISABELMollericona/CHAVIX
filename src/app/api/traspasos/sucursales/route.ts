import { NextResponse } from "next/server";
import * as g from "@/lib/inventario/gestion";
import { usuarioActual } from "@/lib/inventario/acceso";
import { manejar } from "@/lib/inventario/http";

export async function GET() {
  try { return NextResponse.json(await g.sucursalesDestino((await usuarioActual())?.sucursalId ?? 1)); } catch (e) { return manejar(e); }
}
