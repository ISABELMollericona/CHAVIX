import { NextResponse } from "next/server";
import { crearProducto, listarProductos } from "@/lib/inventario/productos";
import { requerir } from "@/lib/inventario/acceso";
import { bool, cuerpo, manejar, ok } from "@/lib/inventario/http";

export async function GET(req: Request) {
  try {
    const u = await requerir("catalogo_productos", "ver");
    const q = new URL(req.url).searchParams;
    const g = (k: string) => q.get(k) || undefined;
    return NextResponse.json(await listarProductos({
      marca: g("marca"), categoria: g("categoria"), subcategoria: g("subcategoria"), forma: g("forma"), laboratorio: g("laboratorio"), buscar: g("buscar"),
      receta_medica: bool(q.get("receta_medica")), medicamento_controlado: bool(q.get("medicamento_controlado")),
    }, u.sucursalId));
  } catch (e) { return manejar(e); }
}

export async function POST(req: Request) {
  try { return ok(await crearProducto(await cuerpo(req), req)); } catch (e) { return manejar(e); }
}
