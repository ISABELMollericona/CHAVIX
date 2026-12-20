import { NextResponse } from "next/server";
import { listarMovimientos } from "@/lib/inventario/movimientos";
import { usuarioActual } from "@/lib/inventario/acceso";
import { manejar } from "@/lib/inventario/http";

export async function GET(req: Request) {
  try {
    const q = Object.fromEntries(new URL(req.url).searchParams);
    const u = await usuarioActual();
    return NextResponse.json(await listarMovimientos({ ...q, page: Number(q.page ?? 1) }, u?.sucursalId));
  } catch (e) { return manejar(e); }
}
