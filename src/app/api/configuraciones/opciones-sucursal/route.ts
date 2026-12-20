import { NextResponse } from "next/server";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { sucursales } from "@/db/schema";
import { autorizar } from "@/lib/auth/guard";
import { obtenerConfig } from "@/lib/nucleo/configuraciones";
import { multisucursalHabilitado } from "@/lib/nucleo/sucursales-modo";

export async function GET() {
  const a = await autorizar("configuraciones", "ver");
  if ("res" in a) return a.res;
  if (!(await multisucursalHabilitado())) return NextResponse.json({ message: "No encontrado." }, { status: 404 });
  const lista = JSON.parse((await obtenerConfig("precios_sucursal_lista", "[]")) || "[]") as number[];
  const activas = await db.select().from(sucursales).where(eq(sucursales.estado, 1)).orderBy(asc(sucursales.id));
  return NextResponse.json({
    success: true, precios_habilitado: (await obtenerConfig("precios_sucursal_habilitado", "0")) === "1", precios_sucursales: lista,
    sucursales: activas.filter((s) => s.tipo !== "ALMACEN").map((s) => ({ id: s.id, nombre: s.nombre, codigo_sin: s.codigoSin })),
  });
}
