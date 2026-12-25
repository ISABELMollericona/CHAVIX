import { sql } from "drizzle-orm";
import { filas, N, r2, FECHA_VENTA, IMPORTE_LINEA, STOCK_POR_PRODUCTO } from "./q";

export class Invalido extends Error {}
function rg(p: URLSearchParams) {
  const i = p.get("fecha_inicio"), f = p.get("fecha_fin");
  if (!i || !f || isNaN(+new Date(i)) || isNaN(+new Date(f))) throw new Invalido("fecha_inicio y fecha_fin son obligatorias");
  return { i, f };
}
const V = (i: string, f: string) => sql`${FECHA_VENTA} BETWEEN ${i}::date AND ${f}::date AND f.estado <> 'ANULADA'`;
const LV = sql`facturas f JOIN detalle_factura df ON df.id_factura=f.id JOIN productos p ON p.id=df.id_producto`;

export const avanzados: Record<string, (p: URLSearchParams) => Promise<unknown>> = {
  async "ventas-vendedor"(p) {
    const { i, f } = rg(p);
    const d = await filas(sql`SELECT TRIM(COALESCE(u.nombre,'Sin asignar') || ' ' || COALESCE(u.apellidos,'')) AS nombre_vendedor, COUNT(*) AS total_facturas,
      SUM(f.total) AS monto_total, AVG(f.total) AS promedio FROM facturas f LEFT JOIN usuarios u ON u.id=f.id_usuario WHERE ${V(i, f)}
      GROUP BY u.id, u.nombre, u.apellidos ORDER BY monto_total DESC`);
    return { data: d.map((x) => ({ ...x, total_facturas: N(x.total_facturas), monto_total: N(x.monto_total), promedio: N(x.promedio), comision: r2(N(x.monto_total) * 0.05) })) };
  },
  async "top-10-productos"(p) {
    const { i, f } = rg(p);
    const d = await filas(sql`SELECT p.id, p.codigo, p."Nombre_comercial" AS nombre_producto, SUM(df.cantidad) AS cantidad_vendida, SUM(${IMPORTE_LINEA}) AS ingresos,
      SUM(${IMPORTE_LINEA}) / NULLIF(SUM(df.cantidad),0) AS precio_unitario FROM ${LV} WHERE ${V(i, f)} GROUP BY p.id, p.codigo, p."Nombre_comercial" ORDER BY cantidad_vendida DESC LIMIT 10`);
    return { data: d.map((x) => ({ ...x, cantidad_vendida: N(x.cantidad_vendida), ingresos: N(x.ingresos), precio_unitario: N(x.precio_unitario) })) };
  },
  async "margenes-ganancia"(p) {
    const { i, f } = rg(p);
    const d = await filas(sql`SELECT p.id, p."Nombre_comercial" AS nombre_producto, p."Precio_compra" AS costo_unitario,
      SUM(${IMPORTE_LINEA}) / NULLIF(SUM(df.cantidad),0) AS precio_venta, SUM(df.cantidad) AS unidades_vendidas FROM ${LV} WHERE ${V(i, f)} GROUP BY p.id, p."Nombre_comercial", p."Precio_compra"`);
    const m = d.map((x) => { const pr = N(x.precio_venta), c = N(x.costo_unitario);
      return { ...x, costo_unitario: c, precio_venta: pr, unidades_vendidas: N(x.unidades_vendidas), ganancia_unitaria: r2(pr - c), porcentaje_margen: pr > 0 ? r2((pr - c) / pr * 100) : 0 }; });
    return { data: m.sort((a, b) => b.porcentaje_margen - a.porcentaje_margen) };
  },
  async "ventas-cliente"(p) {
    const { i, f } = rg(p);
    const nom = sql`COALESCE(NULLIF(c.nombre,''), NULLIF(f.cliente_nombre,''), 'Sin nombre')`;
    const d = await filas(sql`SELECT ${nom} AS nombre_cliente, COUNT(*) AS total_facturas, SUM(f.total) AS monto_total, SUM(COALESCE(f.total_pagado,0)) AS monto_pagado,
      SUM(COALESCE(f.total_saldo,0)) AS saldo_deudor FROM facturas f LEFT JOIN clientes c ON c.id=f.id_cliente WHERE ${V(i, f)}
      GROUP BY ${nom} ORDER BY saldo_deudor DESC, monto_total DESC LIMIT 200`);
    return { data: d.map((x) => ({ nombre_cliente: x.nombre_cliente, total_facturas: N(x.total_facturas), monto_total: N(x.monto_total), monto_pagado: N(x.monto_pagado), saldo_deudor: N(x.saldo_deudor) })) };
  },
  async "productos-sin-movimiento"() {
    const d = await filas(sql`SELECT p.id, p."Nombre_comercial" AS nombre_producto, s.cantidad_disponible AS stock_actual, p."Precio_compra" AS costo_unitario,
      s.cantidad_disponible * p."Precio_compra" AS valor_total FROM productos p JOIN ${STOCK_POR_PRODUCTO} s ON s.id_producto=p.id
      WHERE s.cantidad_disponible > 0 AND NOT EXISTS (SELECT 1 FROM movimientos_inventario m WHERE m.id_producto=p.id AND m.created_at >= NOW() - INTERVAL '6 months')
      ORDER BY valor_total DESC`);
    const data = d.map((x) => ({ ...x, stock_actual: N(x.stock_actual), costo_unitario: N(x.costo_unitario), valor_total: N(x.valor_total) }));
    return { total_productos: data.length, valor_total: r2(data.reduce((s, x) => s + x.valor_total, 0)), data };
  },
  async "stock-vencible"() {
    const d = await filas(sql`SELECT l.numero_lote, p."Nombre_comercial" AS nombre_producto, l.cantidad_actual, l.fecha_vencimiento::text AS fecha_vencimiento,
      (l.fecha_vencimiento - (now() AT TIME ZONE 'America/La_Paz')::date) AS dias_vencimiento, l.cantidad_actual * COALESCE(l.costo_unitario, p."Precio_compra", 0) AS valor_lote
      FROM lotes_medicamentos l JOIN productos p ON p.id=l.id_producto WHERE l.estado='ACTIVO' AND l.cantidad_actual > 0
      AND l.fecha_vencimiento BETWEEN (now() AT TIME ZONE 'America/La_Paz')::date AND (now() AT TIME ZONE 'America/La_Paz')::date + 60 ORDER BY l.fecha_vencimiento`);
    const data = d.map((x) => ({ ...x, cantidad_actual: N(x.cantidad_actual), dias_vencimiento: N(x.dias_vencimiento), valor_lote: N(x.valor_lote) }));
    return { total_lotes: data.length, valor_riesgo: r2(data.reduce((s, x) => s + x.valor_lote, 0)), data };
  },
  async "inventario-por-categoria"() {
    const d = await filas(sql`SELECT COALESCE(c.nombre,'Sin categoría') AS nombre_categoria, COUNT(DISTINCT p.id) AS cantidad_productos,
      COALESCE(SUM(s.cantidad_disponible),0) AS cantidad_total, COALESCE(SUM(s.cantidad_disponible * p."Precio_compra"),0) AS valor_costo
      FROM productos p LEFT JOIN subcategoria sc ON sc.id=p.id_subcategoria LEFT JOIN categoria c ON c.id=sc.id_categoria
      LEFT JOIN ${STOCK_POR_PRODUCTO} s ON s.id_producto=p.id WHERE (COALESCE(p.estado,'ACTIVO') <> 'INACTIVO' OR COALESCE(s.stock_total,0) > 0) GROUP BY c.id, c.nombre ORDER BY valor_costo DESC`);
    const tot = d.reduce((s, x) => s + N(x.valor_costo), 0);
    return { data: d.map((x) => ({ nombre_categoria: x.nombre_categoria, cantidad_productos: N(x.cantidad_productos), cantidad_total: N(x.cantidad_total), valor_costo: N(x.valor_costo), porcentaje: tot > 0 ? r2(N(x.valor_costo) / tot * 100) : 0 })) };
  },
  async "rotacion-inventario"(p) {
    const { i, f } = rg(p);
    const dias = Math.max(1, Math.round((+new Date(f) - +new Date(i)) / 864e5) + 1);
    const vend = new Map((await filas(sql`SELECT p.id, SUM(df.cantidad) AS u FROM ${LV} WHERE ${V(i, f)} GROUP BY p.id`)).map((x) => [Number(x.id), N(x.u)]));
    const ps = await filas(sql`SELECT p.id, p."Nombre_comercial" AS nombre_producto, COALESCE(s.cantidad_disponible,0) AS stock_actual FROM productos p LEFT JOIN ${STOCK_POR_PRODUCTO} s ON s.id_producto=p.id
      WHERE COALESCE(p.estado,'ACTIVO') <> 'INACTIVO' OR COALESCE(s.stock_total,0) > 0`);
    const data = ps.map((x) => { const u = vend.get(Number(x.id)) ?? 0, st = N(x.stock_actual), base = st > 0 ? st : Math.max(u, 1);
      return { id: x.id, nombre_producto: x.nombre_producto, stock_actual: st, unidades_vendidas: u, tasa_rotacion: u > 0 ? r2(u / base * (365 / dias)) : 0 }; })
      .filter((x) => x.unidades_vendidas > 0 || x.stock_actual > 0).sort((a, b) => b.tasa_rotacion - a.tasa_rotacion).slice(0, 300);
    return { data };
  },
  async "estado-resultados"(p) {
    const { i, f } = rg(p);
    const [a] = await filas(sql`SELECT COALESCE(SUM(f.total),0) AS t FROM facturas f WHERE ${V(i, f)}`);
    const [b] = await filas(sql`SELECT COALESCE(SUM(df.cantidad * COALESCE(p."Precio_compra",0)),0) AS t FROM ${LV} WHERE ${V(i, f)}`);
    const ingresos = N(a.t), cogs = N(b.t), bruta = ingresos - cogs;
    let gastos = 0;
    try { gastos += N((await filas(sql`SELECT COALESCE(SUM(monto),0) AS t FROM flujo_caja_movimientos WHERE estado='ACTIVO' AND tipo='SALIDA' AND fecha BETWEEN ${i}::date AND ${f}::date`))[0].t); } catch { /* sin flujo de caja */ }
    try { gastos += N((await filas(sql`SELECT COALESCE(SUM(d.debe - d.haber),0) AS t FROM detalle_libro_diario d JOIN libro_diario l ON l.id=d.id_asiento JOIN plan_cuentas pc ON pc.id=d.id_cuenta
      WHERE d.activo AND l.estado <> 'ANULADO' AND pc.tipo LIKE 'GASTO%' AND l.fecha BETWEEN ${i}::date AND ${f}::date`))[0].t); } catch { /* sin contabilidad */ }
    const op = bruta - gastos, imp = ingresos * 0.03 + Math.max(0, op) * 0.25;
    return { data: { periodo: `${i} a ${f}`, ingresos_total: r2(ingresos), cogs: r2(cogs), ganancia_bruta: r2(bruta), margen_bruto_pct: r2(ingresos > 0 ? bruta / ingresos * 100 : 0),
      gastos_op: r2(gastos), ganancia_operacional: r2(op), margen_op_pct: r2(ingresos > 0 ? op / ingresos * 100 : 0), impuestos: r2(imp), ganancia_neta: r2(op - imp) } };
  },
  async "flujo-caja"(p) {
    const { i, f } = rg(p);
    const [v] = await filas(sql`SELECT COALESCE(SUM(f.total),0) AS t FROM facturas f WHERE ${V(i, f)}`);
    let compras = 0, mi = 0, ms = 0;
    try { compras = N((await filas(sql`SELECT COALESCE(SUM(total_pagar),0) AS t FROM compras WHERE estado='ACTIVO' AND DATE(COALESCE(fecha_factura, created_at)) BETWEEN ${i}::date AND ${f}::date`))[0].t); } catch { /* */ }
    try {
      const m = await filas(sql`SELECT tipo, COALESCE(SUM(monto),0) AS t FROM flujo_caja_movimientos WHERE estado='ACTIVO' AND fecha BETWEEN ${i}::date AND ${f}::date GROUP BY tipo`);
      mi = N(m.find((x) => x.tipo === "INGRESO")?.t); ms = N(m.find((x) => x.tipo === "SALIDA")?.t);
    } catch { /* */ }
    const ent = N(v.t) + mi, sal = compras + ms, neto = ent - sal;
    return { data: { periodo: `${i} a ${f}`, entradas: r2(ent), salidas: r2(sal), flujo_neto: r2(neto), variacion_pct: ent > 0 ? r2(neto / ent * 100) : 0 } };
  },
  async "rentabilidad-producto"(p) {
    const { i, f } = rg(p);
    const d = await filas(sql`SELECT p.id, p."Nombre_comercial" AS nombre_producto, SUM(df.cantidad) AS unidades_vendidas, SUM(${IMPORTE_LINEA}) AS ingresos_totales,
      SUM(df.cantidad * COALESCE(p."Precio_compra",0)) AS costo_total FROM ${LV} WHERE ${V(i, f)} GROUP BY p.id, p."Nombre_comercial"`);
    const data = d.map((x) => { const ing = N(x.ingresos_totales), c = N(x.costo_total), g = r2(ing - c);
      return { id: x.id, nombre_producto: x.nombre_producto, unidades_vendidas: N(x.unidades_vendidas), ingresos_totales: ing, costo_total: c, ganancia_total: g, margen_pct: ing > 0 ? r2(g / ing * 100) : 0 }; })
      .sort((a, b) => b.ganancia_total - a.ganancia_total).slice(0, 100);
    return { data };
  },
};
