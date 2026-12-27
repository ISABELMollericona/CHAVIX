import { pedidoSugerido } from "@/lib/operaciones/pedido-sugerido";
import { manejar, ok } from "@/lib/inventario/http";

export async function GET(req: Request) {
  try { return ok(await pedidoSugerido(Number(new URL(req.url).searchParams.get("dias")))); } catch (e) { return manejar(e); }
}
