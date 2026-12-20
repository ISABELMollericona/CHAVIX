import { NextResponse } from "next/server";
import { busquedaDinamica } from "@/lib/inventario/productos";
import { requerir } from "@/lib/inventario/acceso";
import { manejar } from "@/lib/inventario/http";

/** GET /api/productos/busqueda?q=&campo=nombre|codigo|generico (original: /api/productos/busquedaDinamica) */
export async function GET(req: Request) {
  try {
    const u = await requerir("catalogo_productos", "ver");
    const q = new URL(req.url).searchParams;
    return NextResponse.json({ data: await busquedaDinamica(q.get("q") ?? "", q.get("campo") ?? "nombre", !!q.get("solo_tienda"), u.sucursalId) });
  } catch (e) { return manejar(e); }
}
