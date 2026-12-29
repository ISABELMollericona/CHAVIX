import { eq } from "drizzle-orm";
import { db } from "@/db";
import { facturas, detalleFactura } from "@/db/schema";
import { q, sql } from "./db";
import { num, round } from "./numeros";
import { actividadPropia } from "@/lib/nucleo/actividad";
import type { FacturaXml, ConfigXml } from "./xml-factura";
import type { FilaConfig } from "./credenciales";

export type FacturaRow = typeof facturas.$inferSelect;

export async function cargarFactura(id: number): Promise<{ f: FacturaRow; xml: FacturaXml } | null> {
  const [f] = await db.select().from(facturas).where(eq(facturas.id, id)).limit(1);
  if (!f) return null;
  const dets = await db.select().from(detalleFactura).where(eq(detalleFactura.idFactura, id)).orderBy(detalleFactura.id);
  const prods = dets.length
    ? await q<any>(sql`SELECT p.id, p.codigo, p."Nombre_comercial" AS nombre, p.codigo_actividad, p.codigo_producto_sin, u.codigo_siat
        FROM productos p LEFT JOIN unidad_medida u ON u.id = p.id_unidad_medida WHERE p.id IN (${sql.join(dets.map((d) => sql`${d.idProducto ?? 0}`), sql`, `)})`)
    : [];
  const pm = new Map(prods.map((p) => [Number(p.id), p]));
  const [cli] = f.idCliente ? await q<any>(sql`SELECT nombre, nit_ci, tipo_documento, complemento FROM clientes WHERE id = ${f.idCliente}`) : [];
  const [usr] = f.idUsuario ? await q<any>(sql`SELECT nombre, apellidos FROM usuarios WHERE id = ${f.idUsuario}`) : [];
  // facturas guarda además una copia del cliente (cliente_*): se usa si no hay registro
  const cliente = cli ?? (f.clienteNitCi ? { nombre: f.clienteNombre, nit_ci: f.clienteNitCi, tipo_documento: f.clienteTipoDocumento, complemento: null } : null);
  const m = (f.numeroFactura ?? "").match(/^F-(\d+)$/);
  const xml: FacturaXml = {
    id: f.id, numeroSiat: m ? Number(m[1]) : f.id, formaPago: f.formaPago, descuentoValor: num(f.descuentoValor), numeroTarjeta: f.numeroTarjeta,
    leyendaSeleccionada: f.leyendaSeleccionada, codigoMoneda: f.codigoMoneda, tipoCambio: num(f.tipoCambio, 1),
    montoTotalMoneda: f.montoTotalMoneda != null ? num(f.montoTotalMoneda) : null, montoDevuelto: num(f.montoDevuelto), montoDescuentoCd: num(f.montoDescuentoCd),
    numeroFacturaOriginal: f.numeroFacturaOriginal, cufOriginal: f.cufOriginal,
    fechaEmisionOriginal: f.fechaEmisionOriginal ? f.fechaEmisionOriginal.toISOString().slice(0, 23) : null,
    codigoExcepcion: f.codigoExcepcion, cliente: cliente ?? null,
    usuarioNombre: usr ? `${usr.nombre ?? ""} ${usr.apellidos ?? ""}`.trim() : "SISTEMA",
    detalles: dets.map((d) => {
      const p = pm.get(Number(d.idProducto));
      return {
        id: d.id, cantidad: num(d.cantidad, 1), precioUnitario: num(d.precioUnitario), descuentoValor: num(d.descuentoValor), idProducto: d.idProducto, numeroLote: d.numeroLote ?? null, fechaVencimiento: d.fechaVencimiento ?? null,
        producto: p ? { id: p.id, codigo: p.codigo, nombreComercial: p.nombre, codigoActividad: actividadPropia(p.codigo_actividad), codigoProductoSin: p.codigo_producto_sin, unidadCodigoSiat: p.codigo_siat } : null,
      };
    }),
  };
  return { f, xml };
}

export const configXml = (c: FilaConfig): ConfigXml => ({
  nit: String(c.nit ?? ""), codigoSucursal: c.codigoSucursal ?? 0, razonSocial: c.razonSocial, municipio: c.municipio, telefono: c.telefono,
  direccion: c.direccion, actividadEconomica: c.actividadEconomica, leyenda: c.leyenda,
});

export const MAX_DETALLES = 500;
const sub = (d: { cantidad: number; precioUnitario: number; descuentoValor: number }) => round(d.cantidad * d.precioUnitario - d.descuentoValor, 2);

/** SectorFacturaResolver::paraEmision — 35 si algún ítem queda en 0 (bonificación), 1 en otro caso. */
export const sectorParaEmision = (x: FacturaXml) => (x.detalles.some((d) => sub(d) <= 0) ? 35 : 1);

export function validarDetalleContraSector(x: FacturaXml, sector: number): string[] {
  const e: string[] = [];
  x.detalles.forEach((d, i) => {
    const s = sub(d), n = i + 1;
    if (s < 0) { e.push(`ítem ${n}: el descuento supera al importe (subTotal negativo)`); return; }
    if (s <= 0 && sector !== 35) e.push(`ítem ${n}: subTotal 0 solo lo admite el sector 35 (Factura Compra Venta Bonificaciones); este documento declara sector ${sector}`);
    if (d.cantidad <= 0) e.push(`ítem ${n}: la cantidad debe ser mayor que 0`);
    if (d.precioUnitario <= 0) e.push(`ítem ${n}: el precio unitario debe ser mayor que 0`);
  });
  if (x.detalles.length < 1) e.push("la factura no tiene detalle (el XSD exige al menos un item)");
  else if (x.detalles.length > MAX_DETALLES) e.push(`la factura tiene ${x.detalles.length} items y el XSD admite como maximo ${MAX_DETALLES} por documento`);
  const total = round(x.detalles.reduce((a, d) => a + sub(d), 0) - (x.descuentoValor ?? 0), 2);
  if (total <= 0) e.push("montoTotal debe ser mayor que 0 (restricción del XSD en los dos sectores)");
  return e;
}

export const tipoFacturaDocumento = (sector: number) =>
  [24, 29, 47, 48].includes(sector) ? 3 : [3, 4, 5, 6, 7, 8, 9, 10, 20, 28, 33, 36, 40, 42, 43, 45, 46, 49, 50, 52, 54].includes(sector) ? 2 : 1;
