import { NextResponse } from "next/server";
import { actualizarProducto, detalleProducto } from "@/lib/inventario/productos";
import { cuerpo, manejar, ok } from "@/lib/inventario/http";

type P = { params: Promise<{ id: string }> };
export async function GET(_: Request, { params }: P) {
  try { return NextResponse.json(await detalleProducto(Number((await params).id))); } catch (e) { return manejar(e); }
}
export async function PUT(req: Request, { params }: P) {
  try { return ok(await actualizarProducto(Number((await params).id), await cuerpo(req), req)); } catch (e) { return manejar(e); }
}
