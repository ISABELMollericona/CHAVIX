import { NextResponse } from "next/server";
import { crearAccionTerapeutica } from "@/lib/inventario/productos";
import { cuerpo, manejar } from "@/lib/inventario/http";

export async function POST(req: Request) {
  try {
    const r = await crearAccionTerapeutica(String((await cuerpo(req)).nombre ?? ""));
    return NextResponse.json({ id: r.id, nombre: r.nombre });
  } catch (e) { return manejar(e); }
}
