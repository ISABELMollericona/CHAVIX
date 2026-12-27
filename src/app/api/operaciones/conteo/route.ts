import * as c from "@/lib/operaciones/conteo";
import { cuerpo, manejar, ok } from "@/lib/inventario/http";

export async function GET(req: Request) {
  try {
    const q = new URL(req.url).searchParams;
    if (q.has("buscar")) return ok(await c.buscarParaContar(q.get("buscar") ?? ""));
    if (q.has("id")) return ok(await c.detalleConteo(Number(q.get("id"))));
    return ok(await c.listarConteos());
  } catch (e) { return manejar(e); }
}

export async function POST(req: Request) {
  try {
    const b = await cuerpo(req);
    const id = Number(b.id);
    switch (b.accion) {
      case "crear": return ok(await c.crearConteo(String(b.observacion ?? ""), req));
      case "linea": return ok(await c.guardarLinea(id, b));
      case "quitar": return ok(await c.quitarLinea(id, Number(b.id_linea)));
      case "aplicar": return ok(await c.aplicarConteo(id, req));
      case "anular": return ok(await c.anularConteo(id, req));
      default: return ok({}, 400);
    }
  } catch (e) { return manejar(e); }
}
