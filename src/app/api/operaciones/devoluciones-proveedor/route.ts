import * as d from "@/lib/operaciones/devolucion-proveedor";
import { cuerpo, manejar, ok } from "@/lib/inventario/http";
import { unaVez } from "@/lib/inventario/envio";

export async function GET(req: Request) {
  try {
    const q = new URL(req.url).searchParams;
    return ok(q.has("buscar") ? await d.buscarLotes(q.get("buscar") ?? "") : await d.listar());
  } catch (e) { return manejar(e); }
}

export async function POST(req: Request) {
  try {
    const b = await cuerpo(req);
    if (b.accion === "resolver") return ok(await d.resolver(b, req));
    return await unaVez(req, async () => ok(await d.crear(b, req)));
  } catch (e) { return manejar(e); }
}
