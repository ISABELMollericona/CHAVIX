import { NextResponse } from "next/server";
import { crear, listar, tipoValido } from "@/lib/inventario/catalogos";
import { cuerpo, fail, manejar, ok } from "@/lib/inventario/http";

export async function GET(req: Request, { params }: { params: Promise<{ tipo: string }> }) {
  try {
    const { tipo } = await params;
    if (!tipoValido(tipo)) return fail("Catálogo no encontrado", 404);
    return NextResponse.json(await listar(tipo, new URL(req.url).searchParams));
  } catch (e) { return manejar(e); }
}

export async function POST(req: Request, { params }: { params: Promise<{ tipo: string }> }) {
  try {
    const { tipo } = await params;
    if (!tipoValido(tipo)) return fail("Catálogo no encontrado", 404);
    return ok(await crear(tipo, await cuerpo(req), req), 201);
  } catch (e) { return manejar(e); }
}
