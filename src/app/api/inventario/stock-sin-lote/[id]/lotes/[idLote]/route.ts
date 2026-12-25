import { NextResponse } from "next/server";
import { usuarioActual } from "@/lib/inventario/acceso";
import { cuerpo, manejar } from "@/lib/inventario/http";
import { actualizarLoteSinLote, inactivarLoteSinLote } from "@/lib/inventario/panel-stock";

type P = { params: Promise<{ id: string; idLote: string }> };
const suc = async () => (await usuarioActual())?.sucursalId ?? 1;

export async function PUT(req: Request, { params }: P) {
  try { const p = await params; return NextResponse.json(await actualizarLoteSinLote(Number(p.id), Number(p.idLote), await cuerpo(req), req, await suc())); } catch (e) { return manejar(e); }
}
export async function PATCH(req: Request, { params }: P) {
  try { const p = await params; return NextResponse.json(await inactivarLoteSinLote(Number(p.id), Number(p.idLote), req, await suc())); } catch (e) { return manejar(e); }
}
