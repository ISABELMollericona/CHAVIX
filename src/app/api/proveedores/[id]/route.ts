import { NextResponse } from "next/server";
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { proveedores } from "@/db/schema";
import { autorizar } from "@/lib/auth/guard";
import { auditar } from "@/lib/nucleo/auditar";
import { leerJson } from "@/lib/nucleo/http";
import { validarProveedor, valoresProv, NIT_REPETIDO, type DatosProv } from "@/lib/compras/proveedor";

export async function PUT(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const a = await autorizar("compras_proveedores", "editar");
  if ("res" in a) return a.res;
  const id = Number((await ctx.params).id);
  const d = await leerJson<DatosProv>(req);
  const bad = validarProveedor(d);
  if (bad) return NextResponse.json(bad.body, { status: bad.status });
  const [antes] = await db.select().from(proveedores).where(eq(proveedores.id, id));
  if (!antes) return NextResponse.json({ message: "Proveedor no encontrado." }, { status: 404 });
  const doc = d.numero_documento!.trim().toUpperCase();
  if (doc !== "0" && doc !== antes.numeroDocumento.trim().toUpperCase()) {
    const [dup] = await db.select({ id: proveedores.id }).from(proveedores).where(sql`upper(trim(${proveedores.numeroDocumento})) = ${doc} AND ${proveedores.id} <> ${id}`).limit(1);
    if (dup) return NextResponse.json(NIT_REPETIDO, { status: 422 });
  }
  const [p] = await db.update(proveedores).set({ ...valoresProv(d), updatedAt: new Date() }).where(eq(proveedores.id, id)).returning();
  await auditar({ req, idUsuario: a.ok.usuario.id, modulo: "compras", tabla: "proveedores", registroId: id, operacion: "EDITAR_PROVEEDOR", accion: "UPDATE", antes, despues: p });
  return NextResponse.json({ success: true, message: "Proveedor actualizado correctamente" });
}

export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const a = await autorizar("compras_proveedores", "estado");
  if ("res" in a) return a.res;
  const id = Number((await ctx.params).id);
  const [antes] = await db.select().from(proveedores).where(eq(proveedores.id, id));
  if (!antes) return NextResponse.json({ message: "Proveedor no encontrado." }, { status: 404 });
  const estado = antes.estado === "ACTIVO" ? "INACTIVO" : "ACTIVO";
  await db.update(proveedores).set({ estado, updatedAt: new Date() }).where(eq(proveedores.id, id));
  await auditar({ req, idUsuario: a.ok.usuario.id, modulo: "compras", tabla: "proveedores", registroId: id, operacion: "CAMBIAR_ESTADO_PROVEEDOR", accion: "UPDATE", antes: { estado: antes.estado }, despues: { estado } });
  return NextResponse.json({ success: true, message: estado === "ACTIVO" ? "Proveedor activado correctamente" : "Proveedor desactivado correctamente", estado });
}
