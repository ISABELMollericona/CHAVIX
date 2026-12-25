import { NextResponse } from "next/server";
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { sucursales } from "@/db/schema";
import { autorizar } from "@/lib/auth/guard";
import { auditar } from "@/lib/nucleo/auditar";
import { leerJson, validacion } from "@/lib/nucleo/http";
import { PRINCIPAL, multisucursalHabilitado } from "@/lib/nucleo/sucursales-modo";
import { validarSucursal } from "@/lib/nucleo/sucursales";

/** ¿Tiene stock, cajas abiertas o traspasos pendientes? (tablas de otros módulos: se consulta solo si existen) */
async function tieneDatosVivos(id: number) {
  const q = async (consulta: string) => {
    try { return Number(((await db.execute(sql.raw(consulta))).rows[0] as { n: number }).n) > 0; } catch { return false; }
  };
  return (await q(`select count(*)::int n from stock where sucursal_id = ${id} and stock_total > 0`))
    || (await q(`select count(*)::int n from caja_sesiones where sucursal_id = ${id} and estado = 'ABIERTA'`))
    || (await q(`select count(*)::int n from traspasos where estado in ('PENDIENTE','EN_TRANSITO') and (sucursal_origen_id = ${id} or sucursal_destino_id = ${id})`));
}

export async function PUT(req: Request, ctx: { params: Promise<{ sucursal: string }> }) {
  if (!(await multisucursalHabilitado())) return NextResponse.json({ message: "No encontrado." }, { status: 404 });
  const a = await autorizar("sucursales", "editar");
  if ("res" in a) return a.res;
  const id = Number((await ctx.params).sucursal);
  const [s] = await db.select().from(sucursales).where(eq(sucursales.id, id));
  if (!s) return NextResponse.json({ message: "Sucursal no encontrada." }, { status: 404 });
  const b = await leerJson(req);
  // Lo que no llega en la petición se conserva.
  for (const [k, v] of Object.entries({ nombre: s.nombre, tipo: s.tipo ?? "SUCURSAL", codigo_sin: s.codigoSin, direccion: s.direccion, telefono: s.telefono, municipio: s.municipio }))
    if (b[k] === undefined) b[k] = v;
  const v = await validarSucursal(b, id);
  if ("errors" in v) return validacion(v.errors!);
  const datos: typeof v.datos & { estado?: number } = { ...v.datos! };
  if (datos.tipo !== (s.tipo ?? "SUCURSAL") && id === PRINCIPAL)
    return NextResponse.json({ success: false, message: "La sucursal principal no puede convertirse en almacén." }, { status: 422 });
  if (b.estado !== undefined) {
    datos.estado = b.estado === true || b.estado === 1 || b.estado === "1" || b.estado === "true" ? 1 : 0;
    if (id === PRINCIPAL && datos.estado === 0) return NextResponse.json({ success: false, message: "La sucursal principal no se puede desactivar." }, { status: 422 });
    if (datos.estado === 0 && (await tieneDatosVivos(id)))
      return NextResponse.json({ success: false, message: "La sucursal tiene stock, cajas abiertas o traspasos pendientes. Traspase el stock y cierre las cajas antes de desactivarla." }, { status: 422 });
  }
  const [n] = await db.update(sucursales).set(datos).where(eq(sucursales.id, id)).returning();
  await auditar({ req, idUsuario: a.ok.usuario.id, modulo: "sucursales", tabla: "sucursales", registroId: id, operacion: "EDITAR_SUCURSAL", antes: s, despues: n });
  return NextResponse.json({ success: true, message: "Datos guardados.", sucursal: n });
}
