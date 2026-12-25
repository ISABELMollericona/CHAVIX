import { NextResponse } from "next/server";
import { and, eq, ne, sql } from "drizzle-orm";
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

type D = { id?: number; id_producto: number; id_proveedor: number; codigo_proveedor?: string; precio_compra: number; cantidad_minima_pedido?: number | string; dias_entrega?: number | string; es_principal?: boolean; activo?: boolean };
export async function POST(req: Request) {
  const a = await autorizar("compras_proveedores", "editar");
  if ("res" in a) return a.res;
  const d = await leerJson<D>(req);
  const mal = (m: string) => NextResponse.json({ success: false, message: m }, { status: 422 });
  if (!d.id_producto || !d.id_proveedor || d.precio_compra === undefined || String(d.precio_compra) === "") return mal("Producto, proveedor y precio de compra son obligatorios.");
  const precio = Number(d.precio_compra), minima = Number(d.cantidad_minima_pedido || 1), dias = Number(d.dias_entrega || 0);
  if (!(precio >= 0 && precio < 1e10)) return mal("El precio de compra debe ser un número de 0 en adelante.");
  if (!Number.isInteger(minima) || minima < 1) return mal("La cantidad mínima debe ser un entero mayor que 0.");
  if (!Number.isInteger(dias) || dias < 0) return mal("Los días de entrega deben ser un entero de 0 en adelante.");
  const codigo = String(d.codigo_proveedor ?? "").trim();
  if (codigo.length > 100) return mal("Código de proveedor: máximo 100 caracteres.");
  const v = { idProducto: d.id_producto, idProveedor: d.id_proveedor, codigoProveedor: codigo || null, precioCompra: String(precio), cantidadMinimaPedido: minima, diasEntrega: dias, esPrincipal: !!d.es_principal && d.activo !== false, activo: d.activo ?? true, updatedAt: new Date() };
  const [par] = await db.select({ id: productoProveedor.id, activo: productoProveedor.activo }).from(productoProveedor).where(and(eq(productoProveedor.idProducto, v.idProducto), eq(productoProveedor.idProveedor, v.idProveedor)));
  // Al editar (con id) se actualiza ese registro; al crear, una relación activa ya existente no se pisa en silencio.
  if (par && (d.id ? par.id !== d.id : par.activo)) return mal("Ya existe la relación entre ese producto y ese proveedor. Edítela desde la lista.");
  const destino = d.id ?? par?.id;
  const [r] = destino
    ? await db.update(productoProveedor).set(v).where(eq(productoProveedor.id, destino)).returning()
    : await db.insert(productoProveedor).values(v).returning();
  if (!r) return NextResponse.json({ success: false, message: "Registro no encontrado." }, { status: 404 });
  // Un solo proveedor principal por producto.
  if (r.esPrincipal) await db.update(productoProveedor).set({ esPrincipal: false, updatedAt: new Date() }).where(and(eq(productoProveedor.idProducto, r.idProducto), ne(productoProveedor.id, r.id)));
  await auditar({ req, idUsuario: a.ok.usuario.id, modulo: "compras", tabla: "producto_proveedor", registroId: r.id, operacion: "GUARDAR_PRODUCTO_PROVEEDOR", accion: destino ? "UPDATE" : "CREATE", despues: r });
  return NextResponse.json({ success: true, data: r });
}
