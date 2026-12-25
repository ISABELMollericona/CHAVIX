import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { sucursales, sucursalUsuario } from "@/db/schema";
import { autenticado } from "@/lib/auth/guard";
import { leerJson, validacion } from "@/lib/nucleo/http";
import { multisucursalHabilitado } from "@/lib/nucleo/sucursales-modo";
import { modoAcceso } from "@/lib/nucleo/sucursales";

export async function POST(req: Request) {
  if (!(await multisucursalHabilitado())) return NextResponse.json({ message: "No encontrado." }, { status: 404 });
  const a = await autenticado();
  if ("res" in a) return a.res;
  const { usuario, can } = a.ok;
  const b = await leerJson(req);
  const id = Number(b.sucursal_id);
  if (b.sucursal_id === undefined || !Number.isInteger(id) || id < 0) return validacion({ sucursal_id: ["El campo sucursal id es obligatorio."] });
  let permitido = false;
  if (id === 0) permitido = usuario.esAdmin || can("sucursales", "ver_todas");
  else {
    const [s] = await db.select().from(sucursales).where(and(eq(sucursales.id, id), eq(sucursales.estado, 1)));
    if (s) permitido = usuario.esAdmin || (await modoAcceso()) === "libre" ||
      (await db.select().from(sucursalUsuario).where(and(eq(sucursalUsuario.usuarioId, usuario.id), eq(sucursalUsuario.sucursalId, id), eq(sucursalUsuario.activo, true)))).length > 0;
  }
  if (!permitido) return NextResponse.json({ success: false, message: "No tiene acceso a esa sucursal." }, { status: 403 });
  const res = NextResponse.json({ success: true, seleccion: id });
  res.cookies.set("chavix_sucursal", String(id), { path: "/", httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 60 * 60 * 24 * 30 });
  return res;
}
