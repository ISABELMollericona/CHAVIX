import { NextResponse } from "next/server";
import { StockException } from "@/lib/inventario/stock";
import { CompraError } from "./servicio";

export function manejarCompra(e: unknown) {
  if (e instanceof StockException) return NextResponse.json({ success: false, message: e.message, contexto: e.contexto }, { status: e.status });
  if (e instanceof CompraError) return NextResponse.json({ success: false, message: e.message }, { status: e.status });
  console.error(e);
  return NextResponse.json({ success: false, message: "No se pudo completar la operación. No se guardó ningún cambio." }, { status: 500 });
}
export const num = (v: unknown) => Number(v ?? 0) || 0;
