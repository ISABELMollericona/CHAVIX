import { NextResponse } from "next/server";
import { and, asc, eq, inArray, notInArray } from "drizzle-orm";
import { db } from "@/db";
import { sucursales, sucursalUsuario, usuarios } from "@/db/schema";
import { autorizarAdmin } from "@/lib/auth/guard";
import { exigirCodigo } from "@/lib/comunes/guard-oculto";
import { auditar } from "@/lib/nucleo/auditar";
import { leerJson, validacion } from "@/lib/nucleo/http";
import { multisucursalHabilitado } from "@/lib/nucleo/sucursales-modo";

async function existe(id: number) {
  return (await db.select({ id: sucursales.id }).from(sucursales).where(eq(sucursales.id, id))).length > 0;
}

export async function GET(req: Request, ctx: { params: Promise<{ sucursal: string }> }) {
  if (!(await multisucursalHabilitado())) return NextResponse.json({ message: "No encontrado." }, { status: 404 });
  const a = await autorizarAdmin();
  if ("res" in a) return a.res;
  const sinCodigo = await exigirCodigo(a.ok.usuario.id, req);
  if (sinCodigo) return sinCodigo;
  const id = Number((await ctx.params).sucursal);
  if (!(await existe(id))) return NextResponse.json({ message: "No encontrado." }, { status: 404 });
  const asig = new Set((await db.select().from(sucursalUsuario).where(eq(sucursalUsuario.sucursalId, id))).map((x) => x.usuarioId));
  const us = await db.select({ id: usuarios.id, nombre: usuarios.nombre, apellidos: usuarios.apellidos, username: usuarios.username, estado: usuarios.estado }).from(usuarios).orderBy(asc(usuarios.nombre));
  return NextResponse.json({ success: true, usuarios: us.map((u) => ({ id: u.id, nombre: `${u.nombre} ${u.apellidos ?? ""}`.trim(), username: u.username, estado: u.estado, asignado: asig.has(u.id), predeterminada: false })) });
}

export async function PUT(req: Request, ctx: { params: Promise<{ sucursal: string }> }) {
  if (!(await multisucursalHabilitado())) return NextResponse.json({ message: "No encontrado." }, { status: 404 });
  const a = await autorizarAdmin();
  if ("res" in a) return a.res;
  const sinCodigo = await exigirCodigo(a.ok.usuario.id, req);
  if (sinCodigo) return sinCodigo;
  const id = Number((await ctx.params).sucursal);
  if (!(await existe(id))) return NextResponse.json({ message: "No encontrado." }, { status: 404 });
  const b = await leerJson<{ usuarios?: unknown }>(req);
  if (!Array.isArray(b.usuarios)) return validacion({ usuarios: ["El campo usuarios debe estar presente."] });
  const ids = [...new Set((b.usuarios as unknown[]).map((x) => Math.trunc(Number(x))).filter(Number.isFinite))];
  if (ids.length) {
    const ok = await db.select({ id: usuarios.id }).from(usuarios).where(inArray(usuarios.id, ids));
    if (ok.length !== ids.length) return validacion({ "usuarios.*": ["El usuario seleccionado es inválido."] });
  }
  const antes = (await db.select().from(sucursalUsuario).where(eq(sucursalUsuario.sucursalId, id))).map((x) => x.usuarioId);
  const del = ids.length ? db.delete(sucursalUsuario).where(and(eq(sucursalUsuario.sucursalId, id), notInArray(sucursalUsuario.usuarioId, ids))) : db.delete(sucursalUsuario).where(eq(sucursalUsuario.sucursalId, id));
  if (ids.length) await db.batch([del, db.insert(sucursalUsuario).values(ids.map((usuarioId) => ({ usuarioId, sucursalId: id }))).onConflictDoNothing()]);
  else await del;
  await auditar({ req, idUsuario: a.ok.usuario.id, modulo: "sucursales", tabla: "sucursal_usuario", registroId: id, operacion: "ASIGNAR_USUARIOS_SUCURSAL", antes: { usuarios: antes }, despues: { usuarios: ids } });
  return NextResponse.json({ success: true, message: "Usuarios asignados." });
}
