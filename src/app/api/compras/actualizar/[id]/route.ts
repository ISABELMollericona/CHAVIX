import { NextResponse } from "next/server";
import { autorizar } from "@/lib/auth/guard";
import { auditar } from "@/lib/nucleo/auditar";
import { leerJson } from "@/lib/nucleo/http";
import { actualizarCompra, type DatosCompra } from "@/lib/compras/servicio";
import { manejarCompra } from "@/lib/compras/http";

async function handler(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const a = await autorizar("compras_registrodecompra", "editar");
  if ("res" in a) return a.res;
  const id = Number((await ctx.params).id);
  try {
    const r = await actualizarCompra(id, await leerJson<DatosCompra>(req), { id: a.ok.usuario.id, nombre: a.ok.usuario.nombre });
    await auditar({ req, idUsuario: a.ok.usuario.id, modulo: "compras", tabla: "compras", registroId: id, operacion: "EDITAR_COMPRA", accion: "UPDATE", antes: r.antes, despues: r.despues });
    return NextResponse.json({ success: true, compra_id: id, message: "Compra actualizada correctamente. El inventario y los movimientos quedaron sincronizados." });
  } catch (e) { return manejarCompra(e); }
}
export const PUT = handler;
export const POST = handler;
