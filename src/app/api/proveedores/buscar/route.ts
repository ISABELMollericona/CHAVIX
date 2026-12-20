import { NextResponse } from "next/server";
import { and, asc, eq, ilike, or } from "drizzle-orm";
import { db } from "@/db";
import { proveedores } from "@/db/schema";
import { autorizar } from "@/lib/auth/guard";

export async function GET(req: Request) {
  const a = await autorizar("compras_proveedores|compras_pedidos|compras_registrodecompra", "ver");
  if ("res" in a) return a.res;
  const q = new URL(req.url).searchParams.get("q") ?? "";
  const rows = await db.select().from(proveedores)
    .where(and(eq(proveedores.estado, "ACTIVO"), or(ilike(proveedores.nombreFiscal, `%${q}%`), ilike(proveedores.numeroDocumento, `%${q}%`))))
    .orderBy(asc(proveedores.nombreFiscal)).limit(20);
  return NextResponse.json(rows);
}
