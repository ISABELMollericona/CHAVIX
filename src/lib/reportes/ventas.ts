import { sql } from "drizzle-orm";
import { filas, N, r2, hoy, FECHA_VENTA } from "./q";

function rango(p: URLSearchParams) {
  const h = new Date();
  const d = new Date(h.getTime() - 4 * 3600_000 - 90 * 864e5).toISOString().slice(0, 10);
  const fecha = (v: string | null, def: string) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) ? v : def);
  return { desde: fecha(p.get("fecha_desde"), d), hasta: fecha(p.get("fecha_hasta"), hoy()), buscar: (p.get("buscar") || "").trim() };
}
// Las anuladas se listan (el libro de ventas las exige) pero no suman. Fecha en hora de Bolivia.
// Toda venta no anulada cuenta: EMITIDA, PENDIENTE_SIAT (aún sin enviar), VALIDA (anulación revertida) u OBSERVADA.
const COND = (desde: string, hasta: string) => sql`${FECHA_VENTA} BETWEEN ${desde}::date AND ${hasta}::date`;
const VIGENTE = sql`COALESCE(f.estado, 'EMITIDA') <> 'ANULADA'`;

export async function resumenVentas(p: URLSearchParams) {
  const { desde, hasta, buscar } = rango(p);
  const like = `%${buscar}%`;
  // El "Buscar" del récord filtra las ventas por vendedor, cliente, NIT o número.
  const busq = buscar ? sql`AND (f.numero_factura ILIKE ${like}
    OR EXISTS (SELECT 1 FROM clientes cb WHERE cb.id=f.id_cliente AND (cb.nombre ILIKE ${like} OR cb.nit_ci ILIKE ${like}))
    OR EXISTS (SELECT 1 FROM usuarios ub WHERE ub.id=f.id_usuario AND ub.nombre ILIKE ${like}))` : sql``;
  const [t] = await filas(sql`SELECT COALESCE(SUM(f.total),0) AS total, COUNT(*) AS cant FROM facturas f WHERE ${COND(desde, hasta)} AND ${VIGENTE} ${busq}`);
  const total = N(t.total), cant = N(t.cant);
  const dias = await filas(sql`SELECT ${FECHA_VENTA}::text AS fecha, SUM(f.total) AS total, COUNT(*) AS cantidad FROM facturas f
    WHERE ${VIGENTE} AND ${FECHA_VENTA} BETWEEN ${desde}::date AND ${hasta}::date ${busq} GROUP BY 1 ORDER BY 1`);
  const prods = await filas(sql`SELECT p."Nombre_comercial" AS nombre, SUM(d.cantidad) AS cantidad, SUM(d.subtotal) AS monto
    FROM detalle_factura d JOIN facturas f ON f.id=d.id_factura JOIN productos p ON p.id=d.id_producto
    WHERE ${VIGENTE} AND ${FECHA_VENTA} BETWEEN ${desde}::date AND ${hasta}::date ${busq}
    GROUP BY p.id, p."Nombre_comercial" ORDER BY monto DESC LIMIT 10`);
  const clis = await filas(sql`SELECT c.nombre, c.nit_ci, COUNT(f.id) AS cantidad, SUM(f.total) AS total
    FROM facturas f JOIN clientes c ON c.id=f.id_cliente
    WHERE ${VIGENTE} AND ${FECHA_VENTA} BETWEEN ${desde}::date AND ${hasta}::date AND f.id_cliente <> 1 ${busq}
    GROUP BY c.id, c.nombre, c.nit_ci ORDER BY total DESC LIMIT 10`);
  return {
    total_ventas: r2(total), cant_facturas: cant, promedio_venta: cant > 0 ? r2(total / cant) : 0,
    ventas_por_dia: dias.map((x) => ({ fecha: x.fecha, total: N(x.total), cantidad: N(x.cantidad) })),
    top_productos: prods.map((x) => ({ nombre: x.nombre, cantidad: N(x.cantidad), monto: N(x.monto) })),
    top_clientes: clis.map((x) => ({ nombre: x.nombre, nit_ci: x.nit_ci, cantidad: N(x.cantidad), total: N(x.total) })),
  };
}

export async function listadoVentas(p: URLSearchParams) {
  const { desde, hasta, buscar } = rango(p);
  const like = `%${buscar}%`;
  const busq = buscar ? sql`AND (f.numero_factura ILIKE ${like} OR c.nombre ILIKE ${like} OR c.nit_ci ILIKE ${like}
    OR EXISTS (SELECT 1 FROM detalle_factura d2 JOIN productos p2 ON p2.id=d2.id_producto WHERE d2.id_factura=f.id AND (p2."Nombre_comercial" ILIKE ${like} OR p2.codigo ILIKE ${like})))` : sql``;
  const fs = await filas(sql`SELECT f.id, f.numero_factura, f.estado, f.total, f.fecha, f.fecha_emision, f.total_pagado, f.total_saldo, f.descuento_tipo, f.descuento_valor, f.cuf, c.nombre AS cli_nombre, c.nit_ci AS cli_nit,
      u.nombre AS vendedor FROM facturas f LEFT JOIN clientes c ON c.id=f.id_cliente LEFT JOIN usuarios u ON u.id=f.id_usuario
      WHERE ${COND(desde, hasta)} ${busq}
      ORDER BY COALESCE(f.fecha_emision, f.fecha) DESC LIMIT 5000`);
  if (!fs.length) return [];
  const ids = fs.map((f) => Number(f.id));
  const ds = await filas(sql`SELECT d.id_factura, d.cantidad, d.precio_unitario, d.subtotal, d.descuento_tipo, d.descuento_valor,
      p.id AS pid, p.codigo, p."Nombre_comercial" AS nombre, COALESCE(lm.costo_unitario, p."Precio_compra", 0) AS costo, p."Presentacion" AS presentacion, m.nombre AS marca
      FROM detalle_factura d LEFT JOIN productos p ON p.id=d.id_producto LEFT JOIN marca m ON m.id=p.id_marca LEFT JOIN lotes_medicamentos lm ON lm.id=d.id_lote
      WHERE d.id_factura IN (${sql.join(ids.map((i) => sql`${i}`), sql`, `)}) ORDER BY d.id`);
  const q = buscar.toLowerCase();
  return fs.map((f) => {
    const det = ds.filter((d) => d.id_factura === f.id);
    // El subtotal de cada línea ya es neto: el descuento es la diferencia contra precio × cantidad.
    const bruto = (d: typeof det[number]) => N(d.cantidad) * N(d.precio_unitario);
    const neto = (d: typeof det[number]) => (d.subtotal != null ? N(d.subtotal) : bruto(d));
    const descLinea = (d: typeof det[number]) => Math.max(0, r2(bruto(d) - neto(d)));
    const total = N(f.total), est = f.estado ?? "EMITIDA", fecha = f.fecha_emision ?? f.fecha;
    const sumaBruto = det.reduce((s, d) => s + bruto(d), 0), sumaNeto = det.reduce((s, d) => s + neto(d), 0);
    const costo = r2(det.reduce((s, d) => s + N(d.cantidad) * N(d.costo), 0));
    // Al buscar un producto se muestran solo sus líneas; si se halló por cliente o número, todas.
    const halladas = q ? det.filter((d) => `${d.nombre ?? ""} ${d.codigo ?? ""}`.toLowerCase().includes(q)) : [];
    const vistas = halladas.length ? halladas : det;
    const parte = sumaNeto > 0 ? vistas.reduce((s, d) => s + neto(d), 0) / sumaNeto : 1;
    return {
      id: f.id,
      numero_factura: f.numero_factura ?? "F-" + String(f.id).padStart(6, "0"),
      fecha_emision: fecha ? new Date(new Date(fecha).getTime() - 4 * 3600_000).toISOString().replace("T", " ").slice(0, 19) : "",
      cliente: { nombre: f.cli_nombre ?? "Consumidor Final", nit_ci: f.cli_nit ?? "1" },
      almacen: { nombre: "Almacén Principal" },
      vendedor: f.vendedor ?? "-",
      descuentos: det.length ? Math.max(0, r2(sumaBruto - total)) : 0,
      descuento_global: det.length ? Math.max(0, r2((sumaNeto - total) * parte)) : 0,
      codigo_autorizacion: f.cuf ?? "",
      total, estado: est, total_pagado: N(f.total_pagado), total_saldo: N(f.total_saldo), costo, utilidad: r2(total - costo),
      detalles: vistas.map((d) => ({
        cantidad: N(d.cantidad) || 1, precio_venta: N(d.precio_unitario), subtotal: neto(d), costo: r2(N(d.cantidad) * N(d.costo)),
        descuento_pct: bruto(d) > 0 ? r2((descLinea(d) / bruto(d)) * 100) : 0, descuento_monto: descLinea(d),
        producto: { id: d.pid, codigo: d.codigo ?? d.pid ?? "", nombre_comercial: d.nombre ?? "", presentacion: d.presentacion ?? "N/A", marca: d.marca ?? "N/A" },
      })),
    };
  });
}
export const esVentas = async () => [];
export { FECHA_VENTA };
