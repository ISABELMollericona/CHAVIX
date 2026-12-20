import { NextResponse } from "next/server";
import { desc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { pedidos, detallePedidos } from "@/db/schema";
import { autorizar } from "@/lib/auth/guard";
import { auditar } from "@/lib/nucleo/auditar";
import { leerJson } from "@/lib/nucleo/http";

const PERM = "compras_pedidos|compras_registrodecompra|compras_proveedores|compras_informes_reportes";
export async function GET() {
  const a = await autorizar(PERM, "ver");
  if ("res" in a) return a.res;
  const ps = await db.select().from(pedidos).orderBy(desc(pedidos.fecha));
  const ds = await db.select({
    d: detallePedidos,
    nombre: sql<string>`(SELECT COALESCE(p."Nombre_comercial", p."Nombre_generico") FROM productos p WHERE p.id = ${detallePedidos.idProducto})`,
    marca: sql<string>`(SELECT m.nombre FROM productos p JOIN marca m ON m.id = p.id_marca WHERE p.id = ${detallePedidos.idProducto})`,
    barras: sql<string>`(SELECT p."Cod_barrras" FROM productos p WHERE p.id = ${detallePedidos.idProducto})`,
  }).from(detallePedidos);
  return NextResponse.json(ps.map((p) => ({
    id: p.id, fecha: p.fecha.toISOString().slice(0, 10), proveedor: p.proveedor, total: Number(p.total),
    articulos: ds.filter((x) => x.d.pedidoId === p.id).map((x) => ({
      id: x.d.idProducto, nombre: x.nombre ?? x.d.nombreProducto ?? "Sin nombre", nombre_producto: x.nombre ?? x.d.nombreProducto ?? "Sin nombre",
      marca: x.marca ?? "", codigoBarras: x.barras ?? "", cantidad: x.d.cantidad, precioUnit: Number(x.d.precioUnitario), precioVenta: Number(x.d.precioVenta),
      vencimiento: x.d.fechaVencimiento, existencia: null, existenciaTotal: null,
    })),
  })));
}

type Art = { id?: number; cantidad?: number; precioUnit?: number; precioVenta?: number; vencimiento?: string | null };
export async function POST(req: Request) {
  const a = await autorizar("compras_pedidos", "crear");
  if ("res" in a) return a.res;
  const d = await leerJson<{ proveedor?: string; articulos?: Art[]; total?: number; descuento?: number }>(req);
  if (!Array.isArray(d.articulos) || !d.articulos.length || d.total === undefined || isNaN(Number(d.total)))
    return NextResponse.json({ message: "Datos inválidos.", errors: { articulos: ["Agrega al menos un artículo."] } }, { status: 422 });
  const [p] = await db.insert(pedidos).values({ proveedor: d.proveedor ?? null, total: String(d.total), descuento: String(d.descuento ?? 0) }).returning();
  await db.insert(detallePedidos).values(d.articulos.map((x) => ({
    pedidoId: p.id, idProducto: x.id ?? null, cantidad: x.cantidad ?? 1, precioUnitario: String(x.precioUnit ?? 0),
    precioTotal: String((x.cantidad ?? 1) * (x.precioUnit ?? 0)), precioVenta: String(x.precioVenta ?? 0), fechaVencimiento: x.vencimiento || null,
  })));
  await auditar({ req, idUsuario: a.ok.usuario.id, modulo: "compras", tabla: "pedidos", registroId: p.id, operacion: "CREAR_PEDIDO", accion: "CREATE", despues: { ...p, articulos: d.articulos.length } });
  return NextResponse.json({ success: true, pedido_id: p.id, message: "Pedido registrado correctamente." });
}
void eq;
