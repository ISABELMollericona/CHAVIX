import { actualizar, eliminarOAlternar, tipoValido } from "@/lib/inventario/catalogos";
import { cuerpo, fail, manejar, ok } from "@/lib/inventario/http";

type P = { params: Promise<{ tipo: string; id: string }> };

export async function PUT(req: Request, { params }: P) {
  try {
    const { tipo, id } = await params;
    if (!tipoValido(tipo)) return fail("Catálogo no encontrado", 404);
    return ok(await actualizar(tipo, Number(id), await cuerpo(req), req));
  } catch (e) { return manejar(e); }
}

/** DELETE: alterna ACTIVO/INACTIVO (categoría, subcategoría, marca, unidad) o elimina (laboratorio, forma farmacéutica). */
export async function DELETE(req: Request, { params }: P) {
  try {
    const { tipo, id } = await params;
    if (!tipoValido(tipo)) return fail("Catálogo no encontrado", 404);
    return ok(await eliminarOAlternar(tipo, Number(id), req));
  } catch (e) { return manejar(e); }
}
