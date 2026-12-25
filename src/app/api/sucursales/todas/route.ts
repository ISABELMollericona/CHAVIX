import { NextResponse } from "next/server";
import { asc, sql } from "drizzle-orm";
import { db } from "@/db";
import { sucursales, sucursalUsuario } from "@/db/schema";
import { autorizar } from "@/lib/auth/guard";
import { multisucursalHabilitado } from "@/lib/nucleo/sucursales-modo";

export async function GET() {
  if (!(await multisucursalHabilitado())) return NextResponse.json({ message: "No encontrado." }, { status: 404 });
  const a = await autorizar("sucursales", "ver");
  if ("res" in a) return a.res;
  const lista = await db.select({
    id: sucursales.id, nombre: sucursales.nombre, tipo: sucursales.tipo, codigo_sin: sucursales.codigoSin, direccion: sucursales.direccion,
    telefono: sucursales.telefono, municipio: sucursales.municipio, estado: sucursales.estado,
    usuarios_count: sql<number>`(select count(*)::int from ${sucursalUsuario} where ${sucursalUsuario.sucursalId} = ${sucursales.id} and ${sucursalUsuario.activo})`,
  }).from(sucursales).orderBy(asc(sucursales.id));
  return NextResponse.json({
    success: true, sucursales: lista, limite: 0, limite_almacenes: 0,
    activas: lista.filter((s) => s.estado === 1 && s.tipo !== "ALMACEN").length,
    almacenes_activos: lista.filter((s) => s.estado === 1 && s.tipo === "ALMACEN").length,
  });
}
