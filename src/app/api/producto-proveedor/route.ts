import { NextResponse } from "next/server";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { productoProveedor } from "@/db/schema";
import { autorizar } from "@/lib/auth/guard";
import { auditar } from "@/lib/nucleo/auditar";
import { leerJson } from "@/lib/nucleo/http";

const PERM = "compras_proveedores|compras_pedidos|compras_registrodecompra";
export async function GET(req: Request) {
  const a = await autorizar(PERM, "ver");
  if ("res" in a) return a.res;
  const sp = new URL(req.url).searchParams;
  const w = [sp.get("id_producto") ? eq(productoProveedor.idProducto, Number(sp.get("id_producto"))) : undefined, sp.get("id_proveedor") ? eq(productoProveedor.idProveedor, Number(sp.get("id_proveedor"))) : undefined];
  const rows = await db.select({ pp: productoProveedor,
    producto: sql<string>`(SELECT COALESCE(p."Nombre_comercial", p."Nombre_generico") FROM productos p WHERE p.id = ${productoProveedor.idProducto})`,
    proveedor: sql<string>`(SELECT v.nombre_fiscal FROM proveedores v WHERE v.id = ${productoProveedor.idProveedor})` }).from(productoProveedor).where(and(...w));
  return NextResponse.json(rows.map((r) => ({ ...r.pp, producto: r.producto, proveedor: r.proveedor })));
}

type D = { id_producto: number; id_proveedor: number; codigo_proveedor?: string; precio_compra: number; cantidad_minima_pedido?: number; dias_entrega?: number; es_principal?: boolean; activo?: boolean };
export async function POST(req: Request) {
  const a = await autorizar("compras_proveedores", "editar");
  if ("res" in a) return a.res;
  const d = await leerJson<D>(req);
  if (!d.id_producto || !d.id_proveedor || d.precio_compra === undefined) return NextResponse.json({ message: "Producto, proveedor y precio de compra son obligatorios." }, { status: 422 });
  const v = { idProducto: d.id_producto, idProveedor: d.id_proveedor, codigoProveedor: d.codigo_proveedor ?? null, precioCompra: String(d.precio_compra), cantidadMinimaPedido: d.cantidad_minima_pedido ?? 1, diasEntrega: d.dias_entrega ?? 0, esPrincipal: !!d.es_principal, activo: d.activo ?? true, updatedAt: new Date() };
  const [r] = await db.insert(productoProveedor).values(v).onConflictDoUpdate({ target: [productoProveedor.idProducto, productoProveedor.idProveedor], set: v }).returning();
  await auditar({ req, idUsuario: a.ok.usuario.id, modulo: "compras", tabla: "producto_proveedor", registroId: r.id, operacion: "GUARDAR_PRODUCTO_PROVEEDOR", accion: "UPDATE", despues: r });
  return NextResponse.json({ success: true, data: r });
}
