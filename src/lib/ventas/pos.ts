import { sql } from "drizzle-orm";
import { db } from "@/db";
import { n, sucursalActual } from "./comun";
import { obtenerConfig } from "@/lib/nucleo/configuraciones";

type Rows<T> = { rows: T[] };

/** Port de VentasController::apiProductos (catálogo del POS con existencia y lotes disponibles). */
export async function productosPos(p: { search?: string | null; solo_tienda?: boolean; solo_activos?: boolean }) {
  const suc = await sucursalActual();
  const s = p.search?.trim() ? `%${p.search.trim()}%` : null;
  const r = (await db.execute(sql`
    SELECT p.id, p.codigo, p."Nombre_comercial" AS nombre_comercial, p."Nombre_generico" AS nombre_generico, ff.nombre AS forma_farmaceutica, p."Concentracion" AS concentracion,
      COALESCE(NULLIF(p."Accion_terapeutica",''), (SELECT string_agg(a.nombre, ', ') FROM producto_accion_terapeutica pa JOIN acciones_terapeuticas a ON a.id = pa.id_accion_terapeutica WHERE pa.activo AND pa.id_producto = p.id), '') AS accion_terapeutica,
      p."Presentacion" AS presentacion, p.registro_sanitario, l.nombre AS laboratorio, m.nombre AS marca, c.nombre AS categoria, sc.nombre AS subcategoria, um.nombre AS unidad_medida,
      p."Cod_barrras" AS codigo_barras, p.cod_impuestos_nacionales AS codigo_impuestos, p.producto_impuestos, p.codigo_actividad, p."Precio_compra" AS precio_compra,
      p."Margen_utilidad" AS margen_utilidad, COALESCE(ps.precio_venta, p."Precio_venta") AS precio_venta, p."Cant_min_inventario" AS cantidad_minima, p."Cant_max_inventario" AS cantidad_maxima,
      p."Control_inventario" AS control_inventario, p.estado,
      COALESCE((SELECT SUM(st.cantidad_disponible) FROM stock st WHERE st.id_producto = p.id AND st.sucursal_id = ${suc}), 0)::int AS existencia,
      COALESCE((SELECT json_agg(json_build_object('id_stock', lm.id, 'id_lote', lm.id, 'numero_lote', lm.numero_lote, 'fecha_vencimiento', to_char(lm.fecha_vencimiento,'YYYY-MM-DD'),
        'cantidad_disponible', lm.cantidad_actual, 'dias_vencimiento', (lm.fecha_vencimiento - (now() AT TIME ZONE 'America/La_Paz')::date)) ORDER BY lm.fecha_vencimiento)
        FROM lotes_medicamentos lm WHERE lm.id_producto = p.id AND lm.sucursal_id = ${suc} AND lm.cantidad_actual > 0), '[]'::json) AS lotes
    FROM productos p
      LEFT JOIN forma_farmaceutica ff ON ff.id = p.id_forma_farmaceutica LEFT JOIN laboratorios l ON l.id = p.id_laboratorio LEFT JOIN marca m ON m.id = p.id_marca
      LEFT JOIN subcategoria sc ON sc.id = p.id_subcategoria LEFT JOIN categoria c ON c.id = COALESCE(sc.id_categoria, p.id_categoria) LEFT JOIN unidad_medida um ON um.id = p.id_unidad_medida
      LEFT JOIN producto_precios_sucursal ps ON ps.producto_id = p.id AND ps.sucursal_id = ${suc}
    WHERE (${s}::text IS NULL OR p."Nombre_comercial" ILIKE ${s} OR p."Nombre_generico" ILIKE ${s} OR p.codigo ILIKE ${s} OR p."Cod_barrras" ILIKE ${s}
        OR p."Presentacion" ILIKE ${s} OR p."Concentracion" ILIKE ${s} OR p."Precio_venta"::text ILIKE ${s}
        OR EXISTS (SELECT 1 FROM producto_accion_terapeutica pa JOIN acciones_terapeuticas a ON a.id = pa.id_accion_terapeutica WHERE pa.activo AND pa.id_producto = p.id AND a.nombre ILIKE ${s})
        OR EXISTS (SELECT 1 FROM producto_principio_activo pp JOIN principios_activos x ON x.id = pp.id_principio_activo WHERE pp.activo AND pp.id_producto = p.id AND x.nombre ILIKE ${s}))
      AND (${!!p.solo_tienda} = false OR p.mostrar_en_tienda = true)
      AND (${!!p.solo_activos} = false OR p.estado IN ('ACTIVO','1'))
    ORDER BY p."Nombre_comercial"`)) as unknown as Rows<Record<string, any>>; // eslint-disable-line @typescript-eslint/no-explicit-any
  const venderVencidos = (await obtenerConfig("vender_vencidos", "0")) === "1";
  const data = r.rows.map((x) => {
    const lotes = (x.lotes as { cantidad_disponible: number; dias_vencimiento: number }[]) ?? [];
    const enLotes = lotes.reduce((a, l) => a + l.cantidad_disponible, 0);
    // Regla: no existe producto sin lote. El stock sin lote (legado) no se ofrece ni cuenta como vendible hasta regularizarlo
    // en Inventario → Stock sin lote. (El Laravel original lo mostraba como fila «SIN LOTE».)
    const todos = lotes;
    const prox = lotes[0] as { fecha_vencimiento?: string; dias_vencimiento?: number } | undefined;
    return { ...x, precio_venta: x.precio_venta, existencia: Math.max(0, Math.min(x.existencia, enLotes)), vencimiento: prox?.fecha_vencimiento ?? "", dias_vencimiento: n(prox?.dias_vencimiento), lotes: todos, vender_vencidos: venderVencidos };
  });
  return { sucursal_id: suc, total_productos: data.length, data };
}

/** VentaLoteController::obtenerLotesUrl */
export async function lotesDeProducto(idProducto: number) {
  const p = (await db.execute(sql`SELECT id, "Nombre_comercial" AS nombre, codigo FROM productos WHERE id = ${idProducto}`)) as unknown as Rows<Record<string, unknown>>;
  if (!p.rows[0]) return null;
  const l = (await db.execute(sql`SELECT id, numero_lote, to_char(fecha_vencimiento,'YYYY-MM-DD') AS fecha_vencimiento, cantidad_actual AS cantidad_disponible, cantidad_recibida, estado
    FROM lotes_medicamentos WHERE id_producto = ${idProducto} AND cantidad_actual > 0 ORDER BY fecha_vencimiento`)) as unknown as Rows<{ cantidad_disponible: number }>;
  return { success: true, producto: p.rows[0], stock_total: l.rows.reduce((a, x) => a + x.cantidad_disponible, 0), lotes: l.rows };
}
