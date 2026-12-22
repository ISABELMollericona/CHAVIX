/** Rutas /api/test/*-casos de Laravel: solo admin, con acceso avanzado y únicamente en Pruebas/Piloto. */
import { NextResponse } from "next/server";
import { guardaPanelOculto } from "@/lib/comunes/guard-oculto";
import { cargarCredenciales } from "@/lib/siat/credenciales-bd";
import { ambienteActivo } from "@/lib/siat/config";
import * as casos from "@/lib/siat/casos-prueba";

export const maxDuration = 300;
type Ctx = { params: Promise<{ accion: string }> };

async function entrar(req: Request) {
  const a = await guardaPanelOculto(req);
  if ("res" in a) return a;
  await cargarCredenciales();
  if (ambienteActivo() !== 2) return { res: NextResponse.json({ success: false, message: "El panel de pruebas solo funciona en el ambiente de Pruebas/Piloto." }, { status: 403 }) };
  return a;
}
const fallo = (e: unknown) => NextResponse.json({ success: false, error: (e as Error).message }, { status: 500 });

export async function GET(req: Request, { params }: Ctx) {
  const a = await entrar(req); if ("res" in a) return a.res;
  const { accion } = await params;
  try {
    if (accion === "listar") return NextResponse.json({ success: true, data: await casos.listar() });
    if (accion === "detalle") return NextResponse.json(await casos.detalle(Number(new URL(req.url).searchParams.get("id"))));
  } catch (e) { return fallo(e); }
  return NextResponse.json({ message: "No encontrado" }, { status: 404 });
}
export async function POST(req: Request, { params }: Ctx) {
  const a = await entrar(req); if ("res" in a) return a.res;
  const { accion } = await params;
  const uid = a.ok.usuario.id;
  try {
    if (accion === "generar") return NextResponse.json(await casos.generar(uid));
    if (accion === "reintegrar") return NextResponse.json(await casos.reintegrar(uid));
    if (accion === "emitir") return NextResponse.json(await casos.emitir(Number((await req.json().catch(() => ({}))).id), uid, req));
  } catch (e) { return fallo(e); }
  return NextResponse.json({ message: "No encontrado" }, { status: 404 });
}
