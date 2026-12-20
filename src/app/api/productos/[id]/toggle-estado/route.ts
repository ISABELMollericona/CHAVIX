import { alternarEstadoProducto } from "@/lib/inventario/productos";
import { manejar, ok } from "@/lib/inventario/http";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try { return ok(await alternarEstadoProducto(Number((await params).id), req)); } catch (e) { return manejar(e); }
}
