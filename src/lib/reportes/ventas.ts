import { sql } from "drizzle-orm";
import { filas, N, r2, hoy, FECHA_VENTA } from "./q";

function rango(p: URLSearchParams) {
  const h = new Date();
  const d = new Date(h.getTime() - 90 * 864e5).toISOString().slice(0, 10);
  return { desde: p.get("fecha_desde") || d, hasta: p.get("fecha_hasta") || hoy(), buscar: p.get("buscar") || "" };
}
const COND = (desde: string, hasta: string) => sql`((f.estado = 'EMITIDA' AND DATE(f.fecha_emision) BETWEEN ${desde}::date AND ${hasta}::date)
  OR (f.estado = 'ANULADA' AND DATE(f.fecha) BETWEEN ${desde}::date AND ${hasta}::date))`;

export async function resumenVentas(p: URLSearchParams) {
  const { desde, hasta } = rango(p);
  const [t] = await filas(sql`SELECT COALESCE(SUM(f.total),0) AS total, COUNT(*) AS cant FROM facturas f WHERE ${COND(desde, hasta)}`);
  const total = N(t.total), cant = N(t.cant);
  const dias = await filas(sql`SELECT DATE(f.fecha_emision)::text AS fecha, SUM(f.total) AS total, COUNT(*) AS cantidad FROM facturas f
    WHERE f.estado='EMITIDA' AND DATE(f.fecha_emision) BETWEEN ${desde}::date AND ${hasta}::date GROUP BY 1 ORDER BY 1`);
  const prods = await filas(sql`SELECT p."Nombre_comercial" AS nombre, SUM(d.cantidad) AS cantidad, SUM(d.subtotal) AS monto
    FROM detalle_factura d JOIN facturas f ON f.id=d.id_factura JOIN productos p ON p.id=d.id_producto
    WHERE f.estado='EMITIDA' AND DATE(f.fecha_emision) BETWEEN ${desde}::date AND ${hasta}::date
    GROUP BY p.id, p."Nombre_comercial" ORDER BY monto DESC LIMIT 10`);
  const clis = await filas(sql`SELECT c.nombre, c.nit_ci, COUNT(f.id) AS cantidad, SUM(f.total) AS total
    FROM facturas f JOIN clientes c ON c.id=f.id_cliente
    WHERE f.estado='EMITIDA' AND DATE(f.fecha_emision) BETWEEN ${desde}::date AND ${hasta}::date AND f.id_cliente <> 1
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
  const fs = await filas(sql`SELECT f.id, f.numero_factura, f.estado, f.total, f.fecha, f.fecha_emision, c.nombre AS cli_nombre, c.nit_ci AS cli_nit,
      u.nombre AS vendedor FROM facturas f LEFT JOIN clientes c ON c.id=f.id_cliente LEFT JOIN usuarios u ON u.id=f.id_usuario
      WHERE ${COND(desde, hasta)} ${busq}
      ORDER BY (CASE WHEN f.estado='EMITIDA' THEN f.fecha_emision ELSE f.fecha END) DESC LIMIT 500`);
  if (!fs.length) return [];
  const ids = fs.map((f) => Number(f.id));
  const ds = await filas(sql`SELECT d.id_factura, d.cantidad, d.precio_unitario, d.subtotal, d.descuento_tipo, d.descuento_valor,
      p.id AS pid, p.codigo, p."Nombre_comercial" AS nombre, p."Presentacion" AS presentacion, m.nombre AS marca
      FROM detalle_factura d LEFT JOIN productos p ON p.id=d.id_producto LEFT JOIN marca m ON m.id=p.id_marca
      WHERE d.id_factura IN (${sql.join(ids.map((i) => sql`${i}`), sql`, `)}) ORDER BY d.id`);
  const q = buscar.toLowerCase();
  return fs.map((f) => {
    const det = ds.filter((d) => d.id_factura === f.id);
    const descMonto = (d: typeof det[number]) => {
      const bruto = N(d.cantidad) * N(d.precio_unitario);
      return d.descuento_tipo === "PORCENTAJE" ? bruto * N(d.descuento_valor) / 100 : N(d.descuento_valor);
    };
    const est = f.estado ?? "EMITIDA";
    const fecha = est === "EMITIDA" ? f.fecha_emision : f.fecha;
    return {
      id: f.id,
      numero_factura: f.numero_factura ?? "F-" + String(f.id).padStart(6, "0"),
      fecha_emision: fecha ? new Date(fecha).toISOString().replace("T", " ").slice(0, 19) : "",
      cliente: { nombre: f.cli_nombre ?? "Consumidor Final", nit_ci: f.cli_nit ?? "1" },
      almacen: { nombre: "Almacén Principal" },
      vendedor: f.vendedor ?? "-",
      descuentos: det.reduce((s, d) => s + descMonto(d), 0),
      total: N(f.total), estado: est,
      detalles: det.filter((d) => !q || `${d.nombre ?? ""} ${d.codigo ?? ""}`.toLowerCase().includes(q)).map((d) => ({
        cantidad: N(d.cantidad) || 1, precio_venta: N(d.precio_unitario),
        subtotal: d.subtotal != null ? N(d.subtotal) : N(d.cantidad) * N(d.precio_unitario),
        descuento_pct: d.descuento_tipo === "PORCENTAJE" ? N(d.descuento_valor) : 0, descuento_monto: descMonto(d),
        producto: { id: d.pid, codigo: d.codigo ?? d.pid ?? "", nombre_comercial: d.nombre ?? "", presentacion: d.presentacion ?? "N/A", marca: d.marca ?? "N/A" },
      })),
    };
  });
}
export const esVentas = async () => [];
export { FECHA_VENTA };
