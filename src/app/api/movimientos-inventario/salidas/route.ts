import { NextResponse } from "next/server";
import { listarSalidas } from "@/lib/inventario/movimientos";
import { usuarioActual } from "@/lib/inventario/acceso";
import { manejar } from "@/lib/inventario/http";

export async function GET(req: Request) {
  try {
    const q = Object.fromEntries(new URL(req.url).searchParams);
    return NextResponse.json(await listarSalidas({ ...q, page: Number(q.page ?? 1), agrupar: ["1", "true"].includes(q.agrupar) }, (await usuarioActual())?.sucursalId));
  } catch (e) { return manejar(e); }
}
