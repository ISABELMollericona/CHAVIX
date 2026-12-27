import { sql } from "drizzle-orm";
import { db } from "@/db";
import { requerir } from "@/lib/inventario/acceso";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;
const rows = (r: unknown) => (r as { rows: Row[] }).rows;

/**
 * Qué pedir y a quién, según lo vendido en los últimos `periodo` días.
 * Se sugiere cuando el stock no alcanza para `cobertura` días o está en el mínimo;
 * la cantidad completa hasta la cobertura (o hasta el máximo, si está en el mínimo).
 * No cuentan los lotes vencidos.
 */
export async function pedidoSugerido(cobertura: number, periodo = 30) {
  const u = await requerir("compras_pedidos", "ver");
  const suc = u.sucursalId;
  const dias = Math.min(180, Math.max(1, Math.trunc(cobertura) || 15));
  const ps = rows(await db.execute(sql`
    WITH ventas AS (
      SELECT d.id_producto, sum(d.cantidad::numeric)::float AS vendido FROM detalle_factura d JOIN facturas f ON f.id = d.id_factura
      WHERE f.sucursal_id = ${suc} AND upper(f.estado) NOT LIKE 'ANULAD%' AND f.fecha >= now() - make_interval(days => ${periodo}) GROUP BY d.id_producto
    ), vencidos AS (
      SELECT id_producto, sum(cantidad_actual)::int AS n FROM lotes_medicamentos
      WHERE sucursal_id = ${suc} AND cantidad_actual > 0 AND estado IN ('ACTIVO','VENCIDO') AND fecha_vencimiento < (now() - interval '4 hours')::date GROUP BY id_producto
    )
    SELECT p.id, p.codigo, p."Nombre_comercial" AS nombre, p."Cod_barrras" AS barras,
      GREATEST(0, COALESCE((SELECT stock_total FROM stock WHERE id_producto = p.id AND sucursal_id = ${suc} LIMIT 1), 0) - COALESCE(x.n, 0))::int AS stock,
      COALESCE(v.vendido, 0)::float AS vendido, COALESCE(p."Cant_min_inventario", 0) AS minimo, COALESCE(p."Cant_max_inventario", 0) AS maximo,
      COALESCE(pp.precio_compra, p."Precio_compra", 0)::float AS costo, COALESCE(p."Precio_venta", 0)::float AS precio_venta,
      pr.id AS id_proveedor, pr.nombre_fiscal AS proveedor, pr.telefono
    FROM productos p
    LEFT JOIN ventas v ON v.id_producto = p.id LEFT JOIN vencidos x ON x.id_producto = p.id
    LEFT JOIN LATERAL (SELECT id_proveedor, precio_compra FROM producto_proveedor WHERE id_producto = p.id AND activo ORDER BY es_principal DESC, id DESC LIMIT 1) pp ON true
    LEFT JOIN LATERAL (SELECT c.id_proveedor FROM detalle_compras dc JOIN compras c ON c.id = dc.id_compra
      WHERE dc.id_producto = p.id AND dc.activo AND c.estado = 'ACTIVO' AND c.id_proveedor IS NOT NULL ORDER BY c.id DESC LIMIT 1) uc ON true
    LEFT JOIN proveedores pr ON pr.id = COALESCE(pp.id_proveedor, uc.id_proveedor)
    WHERE upper(p.estado) IN ('ACTIVO','1') AND (v.vendido > 0 OR p."Cant_min_inventario" > 0)
    ORDER BY p."Nombre_comercial"`));

  const grupos = new Map<number, { id_proveedor: number; proveedor: string; telefono: string; articulos: Row[] }>();
  for (const p of ps) {
    const diaria = p.vendido / periodo;
    const enMinimo = p.minimo > 0 && p.stock <= p.minimo;
    let objetivo = Math.ceil(diaria * dias);
    if (enMinimo) objetivo = Math.max(objetivo, p.maximo, p.minimo + 1);
    const cantidad = objetivo - p.stock;
    if (cantidad <= 0) continue;
    const k = p.id_proveedor ?? 0;
    if (!grupos.has(k)) grupos.set(k, { id_proveedor: k, proveedor: p.proveedor ?? "Sin proveedor asignado", telefono: p.telefono ?? "", articulos: [] });
    grupos.get(k)!.articulos.push({
      id: p.id, codigo: p.codigo, nombre: p.nombre, stock: p.stock, vendido: p.vendido, cantidad,
      dias_restantes: diaria > 0 ? Math.floor(p.stock / diaria) : null, precioUnit: p.costo, precioVenta: p.precio_venta,
    });
  }
  const lista = [...grupos.values()].sort((a, b) => (a.id_proveedor ? 0 : 1) - (b.id_proveedor ? 0 : 1) || a.proveedor.localeCompare(b.proveedor));
  for (const g of lista) g.articulos.sort((a, b) => (a.dias_restantes ?? 1e9) - (b.dias_restantes ?? 1e9));
  return { cobertura: dias, periodo, grupos: lista, puede_crear: u.can("compras_pedidos", "crear") };
}
