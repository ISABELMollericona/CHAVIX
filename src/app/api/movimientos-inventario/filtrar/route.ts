import { NextResponse } from "next/server";
import { listarMovimientos } from "@/lib/inventario/movimientos";
import { usuarioActual } from "@/lib/inventario/acceso";
import { cuerpo, manejar } from "@/lib/inventario/http";

export async function POST(req: Request) {
  try {
    // El cliente envía los filtros en la query string (como Laravel); el cuerpo JSON puede ir vacío.
    const b = { ...Object.fromEntries(new URL(req.url).searchParams), ...(await cuerpo(req)) } as Record<string, string>;
    const u = await usuarioActual();
    return NextResponse.json(await listarMovimientos({ ...b, page: Number(new URL(req.url).searchParams.get("page") ?? b.page ?? 1) }, u?.sucursalId));
  } catch (e) { return manejar(e); }
}
