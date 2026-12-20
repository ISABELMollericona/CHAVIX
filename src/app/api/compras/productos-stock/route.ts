import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { autorizar } from "@/lib/auth/guard";

export async function GET() {
  const a = await autorizar("compras_pedidos|compras_registrodecompra|compras_proveedores|compras_informes_reportes", "ver");
  if ("res" in a) return a.res;
  const r = await db.execute(sql`
    SELECT p.id, p.codigo, p."Nombre_comercial" AS nombre_comercial, p."Nombre_generico" AS nombre_generico, p."Concentracion" AS concentracion,
      p."Presentacion" AS presentacion, m.nombre AS marca, l.nombre AS laboratorio, p."Cod_barrras" AS codigo_barras, p."Precio_compra" AS precio_compra,
      p."Margen_utilidad" AS margen_utilidad, p."Precio_venta" AS precio_venta, p.estado,
      COALESCE((SELECT SUM(s.stock_total) FROM stock s WHERE s.id_producto = p.id), 0)::int AS existencia
    FROM productos p LEFT JOIN marca m ON m.id = p.id_marca LEFT JOIN laboratorios l ON l.id = p.id_laboratorio
    WHERE p.estado IN ('ACTIVO','1') ORDER BY p."Nombre_comercial"`);
  const productos = (r.rows as Record<string, unknown>[]).map((p) => ({ ...p, existencia_total: p.existencia, vencimiento: "" }));
  return NextResponse.json({ almacen: { nombre: "Almacén Principal" }, productos });
}
