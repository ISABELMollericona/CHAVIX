import { NextResponse } from "next/server";
import { db } from "@/db";
import { configuraciones } from "@/db/schema";
import { autorizar } from "@/lib/auth/guard";

/** Datos que la vista Blade inyectaba en la impresión de compra. */
export async function GET() {
  const a = await autorizar("compras_registrodecompra|compras_pedidos", "ver");
  if ("res" in a) return a.res;
  const rows = await db.select().from(configuraciones);
  const g = (k: string, d: string) => rows.find((r) => r.clave === k)?.valor || d;
  return NextResponse.json({ empresa: g("empresa_nombre", "CHAVIX"), offset: g("invoice_ticket_offset_mm", "0") });
}
