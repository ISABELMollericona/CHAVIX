/** Notas crédito/débito → SIAT (port de NotaCreditoDebitoSiatService, sectores 24 y 47). */
import { eq } from "drizzle-orm";
import { actividadPropia } from "@/lib/nucleo/actividad";
import { db } from "@/db";
import { notasCreditoDebito, detalleNotasCreditoDebito, detalleFactura, facturas } from "@/db/schema";
import { obtenerConfiguracionCompleta, filaConfig, renovarCufd } from "./credenciales";
import { generarCuf } from "./cuf";
import { recepcionFactura } from "./operaciones-soap";
import { bloqueDeNota } from "./reglas-cliente";
import { fechaSiat } from "./tiempo";
import { fmt, num } from "./numeros";
import { siatParams } from "./config";
import { q, sql } from "./db";
import { mensajesSiat, textoMensajes } from "./soap";
import { numeroDe } from "./numeracion";
import { registrarAuditoria } from "@/lib/audit";

const e = (s: unknown) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
const NS = "http://www.w3.org/2001/XMLSchema-instance";

const detalleMin = (act: string, monto: number, trans = 1) =>
  `  <detalle>\n    <actividadEconomica>${act}</actividadEconomica>\n    <codigoProductoSin>${siatParams.codigoProductoSin()}</codigoProductoSin>\n    <codigoProducto>1</codigoProducto>\n` +
  `    <descripcion>Producto devuelto</descripcion>\n    <cantidad>1.00</cantidad>\n    <unidadMedida>${siatParams.unidadMedida()}</unidadMedida>\n    <precioUnitario>${fmt(monto)}</precioUnitario>\n` +
  `    <montoDescuento xmlns:xsi="${NS}" xsi:nil="true"/>\n    <subTotal>${fmt(monto)}</subTotal>\n    <codigoDetalleTransaccion>${trans}</codigoDetalleTransaccion>\n  </detalle>\n`;

type DetNota = { descripcion: string; cantidad: number; precio: number; subTotal: number; codigoSin: string; codigoProducto: string; um: string; actividad: string };
const detalleItem = (d: DetNota, trans = 1) =>
  `  <detalle>\n    <actividadEconomica>${e(d.actividad)}</actividadEconomica>\n    <codigoProductoSin>${d.codigoSin}</codigoProductoSin>\n    <codigoProducto>${e(d.codigoProducto)}</codigoProducto>\n` +
  `    <descripcion>${e(Array.from(d.descripcion).slice(0, 500).join(""))}</descripcion>\n    <cantidad>${fmt(d.cantidad)}</cantidad>\n    <unidadMedida>${d.um}</unidadMedida>\n    <precioUnitario>${fmt(d.precio)}</precioUnitario>\n` +
  `    <montoDescuento xmlns:xsi="${NS}" xsi:nil="true"/>\n    <subTotal>${fmt(d.subTotal)}</subTotal>\n    <codigoDetalleTransaccion>${trans}</codigoDetalleTransaccion>\n  </detalle>\n`;

export async function emitirNota(idNota: number, o: { idUsuario?: number | null; usuarioNombre?: string; req?: Request; _reintento?: boolean } = {}) {
  const [nota] = await db.select().from(notasCreditoDebito).where(eq(notasCreditoDebito.id, idNota)).limit(1);
  if (!nota) return { success: false as const, error: "Nota no encontrada" };
  // REVERTIDA = anulación deshecha: la nota sigue vigente en el SIN
  if (nota.cuf && ["VALIDADA", "ANULADA", "REVERTIDA"].includes((nota.estadoSiat ?? "").toUpperCase()))
    return { success: false as const, error: `La nota ya está ${(nota.estadoSiat ?? "").toUpperCase() === "ANULADA" ? "anulada" : "validada"} en el SIAT; no se vuelve a enviar.` };
  if (enviando.has(idNota)) return { success: false as const, error: "La nota ya se está enviando al SIAT." };
  enviando.add(idNota);
  // con el catch, «Reintentar» muestra el motivo en vez de un error interno
  try { return await emitirNotaInterno(idNota, o, nota); }
  catch (e) { console.error("Emisión de nota", idNota, e); return { success: false as const, error: (e as Error).message }; }
  finally { enviando.delete(idNota); }
}

const enviando = new Set<number>();

async function emitirNotaInterno(idNota: number, o: { idUsuario?: number | null; usuarioNombre?: string; req?: Request; _reintento?: boolean }, nota: typeof notasCreditoDebito.$inferSelect) {
  const dets = await db.select().from(detalleNotasCreditoDebito).where(eq(detalleNotasCreditoDebito.idNota, idNota));
  const devol = dets.filter((d) => d.seccion === "DEVOLUCION");
  if (!devol.length) return { success: false as const, error: "Nota sin detalles de devolución" };
  const [fac] = nota.idFactura ? await db.select().from(facturas).where(eq(facturas.id, nota.idFactura)).limit(1) : [];
  const cufOriginal = nota.cufFacturaOriginal ?? fac?.cuf;
  if (!cufOriginal) return { success: false as const, error: "Factura original no tiene CUF — emitir la factura antes de la nota" };
  const descuentoAdicional = num(nota.descuentoDevolucion) || num(nota.dtoDevolucion);
  const sector = descuentoAdicional > 0 ? 47 : 24;
  const cfg = await obtenerConfiguracionCompleta();
  const fila = await filaConfig();
  if (!cfg || !fila) return { success: false as const, error: "Sin CUIS/CUFD" };
  if (cfg.cufd.length < 30) return { success: false as const, error: "CUFD inválido" };
  const fecha = new Date(); fecha.setMilliseconds(0);
  const nroNota = Number(String(nota.notaNo ?? "").trim() || nota.nroNota || nota.id);
  const cuf = generarCuf({ nit: cfg.nit, fecha, sucursal: cfg.codigoSucursal, modalidad: cfg.codigoModalidad, tipoEmision: siatParams.tipoEmision(), tipoFactura: 3, tipoDocumentoSector: sector,
    numeroFactura: nroNota, puntoVenta: cfg.codigoPuntoVenta, codigoControlCufd: cfg.codigoControlCufd });

  const [cli] = fac?.idCliente ? await q<any>(sql`SELECT nombre, nit_ci, tipo_documento, complemento FROM clientes WHERE id = ${fac.idCliente}`) : [];
  const bloque = bloqueDeNota(cli ?? null, { nit: nota.nitCiCex, nombre: nota.nombreRazonSocial }, { nitCi: fac?.clienteNitCi, tipoDocumento: fac?.clienteTipoDocumento }, siatParams.codigoEmision());
  const montoDevuelto = num(nota.totalDevolucion);
  const montoEfectivo = montoDevuelto > 0 ? Math.round(montoDevuelto * 0.13 * 100) / 100 : 0;
  const fechaStr = fechaSiat(fecha);
  const fechaOrig = nota.fechaFactura ? `${nota.fechaFactura}T00:00:00.000` : fechaStr;
  const nroFacOrig = fac ? numeroDe(fac.numeroFactura) ?? fac.id : Number(nota.idFactura ?? nota.id);
  const pv = fila.codigoPuntoVenta;
  // El SIN compara el detalle 1 con la factura original completa; el detalle 2 es lo devuelto.
  const orig = nota.idFactura ? await db.select().from(detalleFactura).where(eq(detalleFactura.idFactura, nota.idFactura)).orderBy(detalleFactura.id) : [];
  const montoOriginal = orig.length ? Math.round(orig.reduce((a, d) => a + (d.subtotal != null ? num(d.subtotal) : num(d.cantidad, 1) * num(d.precioUnitario)), 0) * 100) / 100 : montoDevuelto;

  let x = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<${sector === 47 ? "notaComputarizadaCreditoDebitoDescuento" : "notaFiscalComputarizadaCreditoDebito"} xmlns:xsi="${NS}">\n  <cabecera>\n`;
  x += `    <nitEmisor>${Number(fila.nit ?? 0)}</nitEmisor>\n    <razonSocialEmisor>${e(fila.razonSocial ?? fila.nombreEmpresa ?? "")}</razonSocialEmisor>\n    <municipio>${e(fila.municipio ?? "")}</municipio>\n`;
  x += `    <telefono>${e(fila.telefono ?? "")}</telefono>\n    <numeroNotaCreditoDebito>${nroNota}</numeroNotaCreditoDebito>\n    <cuf>${cuf}</cuf>\n    <cufd>${cfg.cufd}</cufd>\n`;
  x += `    <codigoSucursal>${Number(fila.codigoSucursal ?? 0)}</codigoSucursal>\n    <direccion>${e(fila.direccion ?? "")}</direccion>\n`;
  x += pv !== null && pv !== "" ? `    <codigoPuntoVenta>${Number(pv)}</codigoPuntoVenta>\n` : `    <codigoPuntoVenta xsi:nil="true"/>\n`;
  x += `    <fechaEmision>${fechaStr}</fechaEmision>\n    <nombreRazonSocial>${e(bloque.nombreRazonSocial)}</nombreRazonSocial>\n    <codigoTipoDocumentoIdentidad>${bloque.codigoTipoDocumentoIdentidad}</codigoTipoDocumentoIdentidad>\n`;
  x += `    <numeroDocumento>${e(bloque.numeroDocumento)}</numeroDocumento>\n`;
  x += bloque.complemento !== null ? `    <complemento>${e(bloque.complemento)}</complemento>\n` : `    <complemento xsi:nil="true"/>\n`;
  x += `    <codigoCliente>${e(String(nroNota))}</codigoCliente>\n    <numeroFactura>${nroFacOrig}</numeroFactura>\n    <numeroAutorizacionCuf>${cufOriginal}</numeroAutorizacionCuf>\n    <fechaEmisionFactura>${fechaOrig}</fechaEmisionFactura>\n`;
  x += `    <montoTotalOriginal>${fmt(montoOriginal)}</montoTotalOriginal>\n`;
  if (sector === 47) x += `    <descuentoAdicional>${fmt(descuentoAdicional)}</descuentoAdicional>\n`;
  x += `    <montoTotalDevuelto>${fmt(montoDevuelto)}</montoTotalDevuelto>\n    <montoDescuentoCreditoDebito>0.00</montoDescuentoCreditoDebito>\n    <montoEfectivoCreditoDebito>${fmt(montoEfectivo)}</montoEfectivoCreditoDebito>\n`;
  x += bloque.codigoExcepcion !== null ? `    <codigoExcepcion>${bloque.codigoExcepcion}</codigoExcepcion>\n` : `    <codigoExcepcion xsi:nil="true"/>\n`;
  x += `    <leyenda>${e(fila.leyenda ?? "")}</leyenda>\n    <usuario>${e(o.usuarioNombre ?? "SISTEMA")}</usuario>\n    <codigoDocumentoSector>${sector}</codigoDocumentoSector>\n  </cabecera>\n`;

  const actividad = fila.actividadEconomica ?? "";
  const ids = [...devol.map((d) => d.idProducto ?? 0), ...orig.map((d) => d.idProducto ?? 0)];
  const prods = ids.length ? await q<any>(sql`SELECT p.id, p."Nombre_comercial" AS nombre, p.codigo, p.codigo_producto_sin, p.codigo_actividad, u.codigo_siat AS um_siat FROM productos p LEFT JOIN unidad_medida u ON u.id = p.id_unidad_medida WHERE p.id IN (${sql.join(ids.map((i) => sql`${i}`), sql`, `)})`) : [];
  const pm = new Map(prods.map((p) => [Number(p.id), p]));
  const items: DetNota[] = devol.map((d) => {
    const p = pm.get(Number(d.idProducto));
    const cantidad = num(d.cantidad, 1), precio = num(d.precioUnitario);
    return { descripcion: d.nombreComercial ?? "Producto", cantidad, precio, subTotal: d.subTotal != null ? num(d.subTotal) : cantidad * precio,
      codigoSin: String(p?.codigo_producto_sin ?? siatParams.codigoProductoSin()), codigoProducto: String(p?.codigo ?? p?.id ?? d.idProducto ?? ""),
      um: String(p?.um_siat || siatParams.unidadMedida()), actividad: actividadPropia(p?.codigo_actividad) ?? actividad };
  });
  const itemsOrig: DetNota[] = orig.map((d) => {
    const p = pm.get(Number(d.idProducto));
    const cantidad = num(d.cantidad, 1), precio = num(d.precioUnitario);
    const nombre = String(p?.nombre ?? devol.find((v) => v.idProducto === d.idProducto)?.nombreComercial ?? "Producto");
    return { descripcion: nombre, cantidad, precio, subTotal: d.subtotal != null ? num(d.subtotal) : cantidad * precio,
      codigoSin: String(p?.codigo_producto_sin ?? siatParams.codigoProductoSin()), codigoProducto: String(p?.codigo ?? p?.id ?? d.idProducto ?? ""),
      um: String(p?.um_siat || siatParams.unidadMedida()), actividad: actividadPropia(p?.codigo_actividad) ?? actividad };
  });
  (itemsOrig.length ? itemsOrig : items).forEach((it) => (x += detalleItem(it, 1)));
  items.forEach((it) => (x += detalleItem(it, 2)));
  x += `</${sector === 47 ? "notaComputarizadaCreditoDebitoDescuento" : "notaFiscalComputarizadaCreditoDebito"}>\n`;
  void detalleMin;

  const { respuesta: data } = await recepcionFactura({ nit: cfg.nit, cuis: cfg.cuis, cufd: cfg.cufd, codigoSucursal: cfg.codigoSucursal, codigoPuntoVenta: cfg.codigoPuntoVenta,
    codigoDocumentoSector: sector, codigoEmision: siatParams.codigoEmision(), tipoFacturaDocumento: 3, codigoModalidad: cfg.codigoModalidad }, x);
  if (data?.transaccion !== true) {
    const m = mensajesSiat(data)[0];
    if (!o._reintento && ["1002", "1003"].includes(String(m?.codigo))) { const r = await renovarCufd(fila, o.idUsuario); if (r.success) return emitirNotaInterno(idNota, { ...o, _reintento: true }, nota); }
    await db.update(notasCreditoDebito).set({ estadoSiat: "RECHAZADA", respuestaSiat: JSON.stringify(data ?? null), xmlGenerado: x, updatedAt: new Date() }).where(eq(notasCreditoDebito.id, idNota));
    return { success: false as const, error: m?.descripcion || textoMensajes(data) || "Rechazado por SIAT sin mensaje", codigo_error: m?.codigo ?? null };
  }
  await db.update(notasCreditoDebito).set({ cuf, cufd: cfg.cufd, estadoSiat: "VALIDADA", xmlGenerado: x, respuestaSiat: JSON.stringify(data), updatedAt: new Date() }).where(eq(notasCreditoDebito.id, idNota));
  await registrarAuditoria({ idUsuario: o.idUsuario, modulo: "siat", tabla: "notas_credito_debito", registroId: idNota, accion: "EMISION_NOTA_SIAT", despues: { cuf, sector, codigoRecepcion: data.codigoRecepcion }, req: o.req });
  return { success: true as const, cuf, sector, monto_devuelto: montoDevuelto, monto_efectivo: montoEfectivo, codigo_recepcion: data.codigoRecepcion ?? null };
}
