import { NextResponse } from "next/server";
import { listarIngresos } from "@/lib/inventario/movimientos";
import { usuarioActual } from "@/lib/inventario/acceso";
import { manejar } from "@/lib/inventario/http";

export async function GET(req: Request) {
  try {
    const q = Object.fromEntries(new URL(req.url).searchParams);
    return NextResponse.json(await listarIngresos({ ...q, page: Number(q.page ?? 1) }, (await usuarioActual())?.sucursalId));
  } catch (e) { return manejar(e); }
}
