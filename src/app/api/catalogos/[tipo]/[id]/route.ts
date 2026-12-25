import { actualizar, alternarEstado, tipoValido } from "@/lib/inventario/catalogos";
import { cuerpo, fail, manejar, ok } from "@/lib/inventario/http";

type P = { params: Promise<{ tipo: string; id: string }> };

export async function PUT(req: Request, { params }: P) {
  try {
    const { tipo, id } = await params;
    if (!tipoValido(tipo)) return fail("Catálogo no encontrado", 404);
    return ok(await actualizar(tipo, Number(id), await cuerpo(req), req));
  } catch (e) { return manejar(e); }
}

/** PATCH: activa o inactiva. No existe borrado. */
export async function PATCH(req: Request, { params }: P) {
  try {
    const { tipo, id } = await params;
    if (!tipoValido(tipo)) return fail("Catálogo no encontrado", 404);
    return ok(await alternarEstado(tipo, Number(id), req));
  } catch (e) { return manejar(e); }
}
