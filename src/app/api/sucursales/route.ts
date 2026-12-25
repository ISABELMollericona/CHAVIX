import { NextResponse } from "next/server";
import { and, asc, eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { db } from "@/db";
import { sucursales, sucursalUsuario } from "@/db/schema";
import { autenticado, autorizar } from "@/lib/auth/guard";
import { auditar } from "@/lib/nucleo/auditar";
import { leerJson, validacion } from "@/lib/nucleo/http";
import { multisucursalHabilitado } from "@/lib/nucleo/sucursales-modo";
import { modoAcceso, validarSucursal } from "@/lib/nucleo/sucursales";


export async function GET() {
  if (!(await multisucursalHabilitado())) return NextResponse.json({ message: "No encontrado." }, { status: 404 });
  const a = await autenticado();
  if ("res" in a) return a.res;
  const { usuario, can } = a.ok;
  const modo = await modoAcceso();
  const activas = await db.select().from(sucursales).where(eq(sucursales.estado, 1)).orderBy(asc(sucursales.id));
  const mias = await db.select().from(sucursalUsuario).where(and(eq(sucursalUsuario.usuarioId, usuario.id), eq(sucursalUsuario.activo, true)));
  const asign = mias.map((x) => x.sucursalId);
  const todas = usuario.esAdmin || modo === "libre";
  const lista = activas.filter((s) => todas || asign.includes(s.id)).map((s) => ({
    id: s.id, nombre: s.nombre, tipo: s.tipo ?? "SUCURSAL", codigo_sin: s.codigoSin, direccion: s.direccion, telefono: s.telefono, municipio: s.municipio, estado: s.estado,
  }));
  const jar = await cookies();
  const sel = Number(jar.get("chavix_sucursal")?.value ?? mias.find((x) => x.predeterminada)?.sucursalId ?? 1);
  const puedeVerTodas = usuario.esAdmin || can("sucursales", "ver_todas");
  const seleccion = sel === 0 ? (puedeVerTodas ? 0 : 1) : lista.some((s) => s.id === sel) ? sel : (lista[0]?.id ?? 1);
  return NextResponse.json({
    success: true, habilitado: true, apagado_pendiente: false, seleccion, puede_ver_todas: puedeVerTodas,
    es_admin: usuario.esAdmin, modo_acceso: modo, limite: 0, sucursales: lista,
  });
}


// POST /api/sucursales (crear)
export async function POST(req: Request) {
  if (!(await multisucursalHabilitado())) return NextResponse.json({ message: "No encontrado." }, { status: 404 });
  const a = await autorizar("sucursales", "editar");
  if ("res" in a) return a.res;
  const v = await validarSucursal(await leerJson(req));
  if ("errors" in v) return validacion(v.errors!);
  const [s] = await db.insert(sucursales).values({ ...v.datos!, estado: 1 }).returning();
  await auditar({ req, idUsuario: a.ok.usuario.id, modulo: "sucursales", tabla: "sucursales", registroId: s.id, operacion: "CREAR_SUCURSAL", accion: "CREATE", despues: s });
  return NextResponse.json({ success: true, message: s.tipo === "ALMACEN" ? "Almacén creado." : "Sucursal creada.", sucursal: s });
}
