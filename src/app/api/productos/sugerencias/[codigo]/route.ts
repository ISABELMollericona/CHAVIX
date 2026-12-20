import { NextResponse } from "next/server";
import { porCodigoBarras } from "@/lib/inventario/productos";
import { requerir } from "@/lib/inventario/acceso";
import { manejar } from "@/lib/inventario/http";

export async function GET(req: Request, { params }: { params: Promise<{ codigo: string }> }) {
  try {
    await requerir("catalogo_productos", "ver");
    return NextResponse.json(await porCodigoBarras(decodeURIComponent((await params).codigo), !!new URL(req.url).searchParams.get("solo_tienda"), true));
  } catch (e) { return manejar(e); }
}
