import * as d from "@/lib/operaciones/devolucion-proveedor";
import { cuerpo, manejar, ok } from "@/lib/inventario/http";

export async function GET(req: Request) {
  try {
    const q = new URL(req.url).searchParams;
    return ok(q.has("buscar") ? await d.buscarLotes(q.get("buscar") ?? "") : await d.listar());
  } catch (e) { return manejar(e); }
}

export async function POST(req: Request) {
  try {
    const b = await cuerpo(req);
    return ok(b.accion === "resolver" ? await d.resolver(b, req) : await d.crear(b, req));
  } catch (e) { return manejar(e); }
}
