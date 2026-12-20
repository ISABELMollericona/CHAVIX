import { NextResponse } from "next/server";
import * as g from "@/lib/inventario/gestion";
import { usuarioActual } from "@/lib/inventario/acceso";
import { cuerpo, manejar } from "@/lib/inventario/http";

const sp = (req: Request) => Object.fromEntries(new URL(req.url).searchParams) as Record<string, string>;
const suc = async () => (await usuarioActual())?.sucursalId ?? 1;
const ctx = async (p: Promise<Record<string, string>>) => Number((await p).id);
void sp; void suc; void cuerpo; void ctx;

export async function GET(req: Request, { params }: { params: Promise<Record<string, string>> }) {
  try { return NextResponse.json(await g.sugerenciaPorId(await ctx(params))); } catch (e) { return manejar(e); }
}

export async function PUT(req: Request, { params }: { params: Promise<Record<string, string>> }) {
  try { return NextResponse.json({ success: true, ...(await g.actualizarSugerencia(await ctx(params), Number((await cuerpo(req)).cantidad_sugerida), req)) }); } catch (e) { return manejar(e); }
}
