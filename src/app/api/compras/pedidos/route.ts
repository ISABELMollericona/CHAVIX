import { NextResponse } from "next/server";
import { and, desc, eq, getTableColumns, sql } from "drizzle-orm";
import { db } from "@/db";
import { dbTx } from "@/db/tx";
import { pedidos, detallePedidos, proveedores } from "@/db/schema";
import { autorizar } from "@/lib/auth/guard";
import { auditar } from "@/lib/nucleo/auditar";
import { leerJson } from "@/lib/nucleo/http";

const PERM = "compras_pedidos|compras_registrodecompra|compras_proveedores|compras_informes_reportes";
export async function GET() {
  const a = await autorizar(PERM, "ver");
  if ("res" in a) return a.res;
  const ps = await db.select({
    ...getTableColumns(pedidos),
    nombreProveedor: sql<string | null>`(SELECT pr.nombre_fiscal FROM proveedores pr WHERE pr.id = ${pedidos.idProveedor})`,
  }).from(pedidos).orderBy(desc(pedidos.fecha));
  const ds = await db.select({
    d: detallePedidos,
    nombre: sql<string>`(SELECT COALESCE(p."Nombre_comercial", p."Nombre_generico") FROM productos p WHERE p.id = ${detallePedidos.idProducto})`,
    marca: sql<string>`(SELECT m.nombre FROM productos p JOIN marca m ON m.id = p.id_marca WHERE p.id = ${detallePedidos.idProducto})`,
    barras: sql<string>`(SELECT p."Cod_barrras" FROM productos p WHERE p.id = ${detallePedidos.idProducto})`,
  }).from(detallePedidos);
  return NextResponse.json(ps.map((p) => ({
    // Fecha en hora de Bolivia (UTC-4), igual que la impresión; si no, después de las 20:00 salía el día siguiente.
    id: p.id, fecha: new Date(p.fecha.getTime() - 4 * 3600_000).toISOString().slice(0, 10), proveedor: p.proveedor ?? p.nombreProveedor, total: Number(p.total), descuento: Number(p.descuento),
    articulos: ds.filter((x) => x.d.pedidoId === p.id).map((x) => ({
      id: x.d.idProducto, nombre: x.nombre ?? x.d.nombreProducto ?? "Sin nombre", nombre_producto: x.nombre ?? x.d.nombreProducto ?? "Sin nombre",
      marca: x.marca ?? "", codigoBarras: x.barras ?? "", cantidad: x.d.cantidad, precioUnit: Number(x.d.precioUnitario), precioVenta: Number(x.d.precioVenta),
      vencimiento: x.d.fechaVencimiento, checked: x.d.marcado, existencia: null, existenciaTotal: null,
    })),
  })));
}

type Art = { id?: number; cantidad?: number; precioUnit?: number; precioVenta?: number; vencimiento?: string | null; checked?: boolean };
export async function POST(req: Request) {
  const a = await autorizar("compras_pedidos", "crear");
  if ("res" in a) return a.res;
  const d = await leerJson<{ proveedor?: string; articulos?: Art[]; total?: number; descuento?: number }>(req);
  if (!Array.isArray(d.articulos) || !d.articulos.length || d.total === undefined || isNaN(Number(d.total)))
    return NextResponse.json({ message: "Datos inválidos.", errors: { articulos: ["Agrega al menos un artículo."] } }, { status: 422 });
  const nombre = d.proveedor?.trim() ?? "";
  if (nombre.length > 255) return NextResponse.json({ message: "Proveedor: máximo 255 caracteres." }, { status: 422 });
  const lineas = d.articulos.map((x) => ({ ...x, cantidad: Number(x.cantidad ?? 1), precioUnit: Number(x.precioUnit ?? 0), precioVenta: Number(x.precioVenta ?? 0) }));
  if (lineas.some((x) => !Number.isInteger(x.cantidad) || x.cantidad < 1 || !(x.precioUnit >= 0 && x.precioUnit < 1e12) || !(x.precioVenta >= 0 && x.precioVenta < 1e12)))
    return NextResponse.json({ message: "Cada artículo necesita una cantidad entera mayor a 0 y precios que no sean negativos." }, { status: 422 });
  const descuento = Number(d.descuento ?? 0);
  const subtotal = lineas.reduce((s, x) => s + x.cantidad * x.precioUnit, 0);
  if (!(descuento >= 0)) return NextResponse.json({ message: "El descuento no puede ser negativo." }, { status: 422 });
  if (descuento > subtotal + 0.005) return NextResponse.json({ message: "El descuento no puede ser mayor que el total del pedido." }, { status: 422 });
  // Si el texto coincide con un proveedor activo, el pedido queda enlazado (la impresión muestra NIT, dirección y teléfono).
  const [prov] = nombre ? await db.select({ id: proveedores.id }).from(proveedores).where(and(eq(proveedores.estado, "ACTIVO"), sql`upper(trim(${proveedores.nombreFiscal})) = ${nombre.toUpperCase()}`)).limit(1) : [];
  // Cabecera y detalle en una transacción: si algo falla no queda un pedido sin artículos.
  const p = await dbTx().transaction(async (tx) => {
    const [cab] = await tx.insert(pedidos).values({ proveedor: nombre || null, idProveedor: prov?.id ?? null, total: Math.max(0, subtotal - descuento).toFixed(2), descuento: descuento.toFixed(2) }).returning();
    await tx.insert(detallePedidos).values(lineas.map((x) => ({
      pedidoId: cab.id, idProducto: x.id ?? null, cantidad: x.cantidad, precioUnitario: String(x.precioUnit),
      precioTotal: (x.cantidad * x.precioUnit).toFixed(2), precioVenta: String(x.precioVenta), fechaVencimiento: x.vencimiento || null, marcado: !!x.checked,
    })));
    return cab;
  });
  await auditar({ req, idUsuario: a.ok.usuario.id, modulo: "compras", tabla: "pedidos", registroId: p.id, operacion: "CREAR_PEDIDO", accion: "CREATE", despues: { ...p, articulos: d.articulos.length } });
  return NextResponse.json({ success: true, pedido_id: p.id, message: "Pedido registrado correctamente." });
}
