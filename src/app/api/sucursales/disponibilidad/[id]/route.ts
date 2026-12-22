import { NextResponse } from "next/server";
import { and, asc, eq, gt, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { lotesMedicamentos, productos, stock, sucursales } from "@/db/schema";
import { autorizar } from "@/lib/auth/guard";
import { multisucursalHabilitado } from "@/lib/nucleo/sucursales-modo";

/** POS (clic derecho): stock, vencimientos y precio de un producto en cada sucursal/almacén. Permiso sucursales.ver_disponibilidad. */
export async function GET(_r: Request, ctx: { params: Promise<{ id: string }> }) {
  if (!(await multisucursalHabilitado())) return NextResponse.json({ message: "No encontrado." }, { status: 404 });
  const a = await autorizar("sucursales", "ver_disponibilidad");
  if ("res" in a) return a.res;
  const p0 = await autorizar("ventas_facturacion", "ver");
  if ("res" in p0) return p0.res;
  const id = Number((await ctx.params).id);
  const [p] = await db.select({ id: productos.id, nombre: productos.nombreComercial, precio: productos.precioVenta }).from(productos).where(eq(productos.id, id));
  if (!p) return NextResponse.json({ message: "Producto no encontrado." }, { status: 404 });

  const stocks = await db.select({ suc: stock.sucursalId, total: sql<number>`coalesce(sum(${stock.stockTotal}),0)::int` })
    .from(stock).where(eq(stock.idProducto, id)).groupBy(stock.sucursalId);
  const lotes = await db.select({ suc: lotesMedicamentos.sucursalId, vence: lotesMedicamentos.fechaVencimiento, cant: sql<number>`sum(${lotesMedicamentos.cantidadActual})::int` })
    .from(lotesMedicamentos)
    .where(and(eq(lotesMedicamentos.idProducto, id), gt(lotesMedicamentos.cantidadActual, 0), inArray(lotesMedicamentos.estado, ["ACTIVO", "VENCIDO"])))
    .groupBy(lotesMedicamentos.sucursalId, lotesMedicamentos.fechaVencimiento).orderBy(asc(lotesMedicamentos.fechaVencimiento));
  const activas = await db.select().from(sucursales).where(eq(sucursales.estado, 1)).orderBy(asc(sucursales.id));
  const hoy = new Date(Date.now() - 4 * 3600_000).toISOString().slice(0, 10);
  const general = Number(p.precio ?? 0).toFixed(2);

  const ubicaciones = activas.map((s) => {
    const almacen = s.tipo === "ALMACEN";
    const total = stocks.find((x) => x.suc === s.id)?.total ?? 0;
    const detalle: { cantidad: number; vence: string | null; vencido: boolean }[] = [];
    let enLotes = 0;
    for (const l of lotes.filter((x) => x.suc === s.id)) {
      const v = String(l.vence).slice(0, 10);
      detalle.push({ cantidad: l.cant, vence: v, vencido: v < hoy });
      enLotes += l.cant;
    }
    if (total - enLotes > 0) detalle.push({ cantidad: total - enLotes, vence: null, vencido: false });
    return {
      id: s.id, nombre: s.nombre, tipo: almacen ? "ALMACEN" : "SUCURSAL", codigo_sin: almacen ? null : s.codigoSin,
      es_actual: false, stock: total, vence: detalle[0]?.vence ?? null, detalle,
      precio: almacen ? null : general, precio_propio: false,
    };
  });
  return NextResponse.json({
    success: true, producto: { id: p.id, nombre: p.nombre, precio_general: general }, ubicaciones,
    stock_total: ubicaciones.reduce((s, u) => s + u.stock, 0),
  });
}
