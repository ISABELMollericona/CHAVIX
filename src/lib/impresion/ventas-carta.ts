/** Documentos de VENTAS en hoja carta con el formato de la factura (sin QR, sin firmas, sin datos fiscales). */
import { datosHtml, esc, extraHtml, f2, fechaBo, informeCartaHtml, notaHtml, sonHtml, tablaHtml, totalesHtml, type EmpresaCarta } from "./informe-carta";
import { numeroEnLetras } from "@/lib/siat/letras";
import { mapearFormaPago } from "@/lib/siat/xml-factura";
import { num } from "@/lib/siat/numeros";
import type { DocImpresion } from "@/lib/siat/impresion";

const METODOS: Record<number, string> = { 1: "Efectivo", 2: "Tarjeta Débito", 3: "Tarjeta Crédito", 4: "Cheque", 5: "Transferencia Bancaria", 6: "QR", 7: "Otro" };

/** Nota de venta (no fiscal): mismos datos que mostraba htmlCarta, con la base compartida. */
export function htmlNotaVentaCarta(doc: NonNullable<DocImpresion>): string {
  const { f, emp, detalles, total } = doc;
  const dec = emp.decimales;
  const nit = f.clienteNitCi || doc.xml.cliente?.nit_ci || "1";
  const metodo = (METODOS[mapearFormaPago(f.formaPago)] ?? "Efectivo").toUpperCase();
  const desc = detalles.reduce((s, d) => s + d.descuento, 0) + num(f.descuentoValor);
  const filas = detalles.map((d) => [
    { html: `<div class="prod-code">${esc(d.codigo)}</div>` },
    { html: `${emp.nombresNegrita ? `<strong class="prod-desc">${esc(d.nombre)}</strong>` : `<div class="prod-desc">${esc(d.nombre)}</div>`}${extraHtml("Unidad de medida: " + d.unidad)}${d.lote ? extraHtml("Lote: " + d.lote) : ""}${d.vencimiento ? extraHtml("Venc: " + d.vencimiento) : ""}${d.subtotal <= 0 && d.descuento > 0 ? '<div class="prod-extra"><strong>BONIFICACIÓN</strong></div>' : ""}` },
    f2(d.cantidad), f2(d.precio, dec), d.descuento > 0 ? "-" + f2(d.descuento, dec) : f2(0, dec), f2(d.subtotal, dec),
  ]);
  return informeCartaHtml({
    emp, titulo: "NOTA DE VENTA", tituloVentana: `Nota de venta ${doc.numeroImpreso}`, puntoVenta: f.codigoPuntoVenta ?? 0,
    identificacion: [["NOTA DE VENTA N°:", doc.numeroImpreso]],
    pie: emp.footer || "",
    cuerpo: [
      datosHtml({
        izq: [["NOMBRE/RAZÓN SOCIAL:", f.clienteNombre ?? doc.xml.cliente?.nombre ?? "CONSUMIDOR FINAL"], ["NIT/CI/CEX:", { html: esc(nit) + (f.nitInvalido ? '<span style="margin-left:4px;padding:0 3px;border:1px solid #000;font-size:7.5px;font-weight:700">NIT NO VÁLIDO</span>' : "") }], ["COMPLEMENTO:", doc.xml.cliente?.complemento ?? ""]],
        der: [["FECHA DE EMISIÓN:", fechaBo(doc.fecha)], ["MÉTODO DE PAGO:", metodo]],
      }),
      tablaHtml({
        columnas: [{ titulo: "Código", ancho: 14 }, { titulo: "Descripción", ancho: 42, align: "l" }, { titulo: "Cant.", ancho: 9, align: "c" }, { titulo: "P. Unitario", ancho: 13, align: "r" }, { titulo: "Descuento", ancho: 12, align: "r" }, { titulo: "Subtotal", ancho: 10, align: "r" }],
        filas, marcaAgua: emp.fondoCarta || emp.logo, sello: f.estado === "ANULADA" ? "ANULADO" : undefined,
      }),
      totalesHtml([["DESCUENTO", "Bs. " + f2(Math.max(0, desc), dec)], ["TOTAL:", "Bs. " + f2(total, dec), { grande: true }]]),
      sonHtml(doc.letras),
    ],
  });
}

type Cot = NonNullable<Awaited<ReturnType<typeof import("@/lib/ventas/cotizaciones").detalle>>>;

/** Cotización (no fiscal). */
export function htmlCotizacionCarta(c: Cot, emp: EmpresaCarta): string {
  const dec = emp.decimales, n = (v: unknown) => Number(v ?? 0);
  const descuento = n(c.descuento), total = n(c.total), subtotal = n(c.importe) || total + descuento;
  const nro = c.nro_cotizacion ?? String(c.id).padStart(7, "0");
  const izq: [string, string][] = [];
  if (c.nombre_cliente || c.nit_ci) izq.push(["CLIENTE:", c.nombre_cliente ?? ""], ["NIT/CI:", c.nit_ci ?? ""]);
  izq.push(["ESTADO:", c.estado ?? ""]);
  const der: [string, string][] = [["FECHA:", c.created_at ? fechaBo(c.created_at) : ""], ["OFERTA VÁLIDA:", c.oferta_valida || "5 días"], ["FORMA DE PAGO:", c.forma_pago ?? ""], ["LUGAR DE ENTREGA:", c.lugar_entrega ?? ""], ["DISPOSICIÓN ENTREGA:", c.disposicion_entrega ?? ""]];
  const filas = c.detalles.map((d) => [{ html: `<div class="prod-code">${esc(d.codigo || "-")}</div>` }, { html: `<div class="prod-desc">${esc(d.nombre_producto || "—")}</div>` }, f2(d.cantidad), f2(n(d.precio_unitario), dec), f2(n(d.sub_total) || d.cantidad * n(d.precio_unitario), dec)]);
  const tot: [string, string, { grande?: boolean }?][] = [];
  if (descuento > 0) tot.push(["SUBTOTAL:", "Bs. " + f2(subtotal, dec)], ["DESCUENTO:", "-Bs. " + f2(descuento, dec)]);
  tot.push(["TOTAL:", "Bs. " + f2(total, dec), { grande: true }]);
  return informeCartaHtml({
    emp, titulo: "COTIZACIÓN", tituloVentana: `Cotización ${nro}`, identificacion: [["COTIZACIÓN N°:", nro]], pie: emp.footer || "",
    cuerpo: [
      datosHtml({ izq: izq.filter(([, v]) => v !== ""), der: der.filter(([, v]) => v !== "") }),
      tablaHtml({ columnas: [{ titulo: "Código", ancho: 14 }, { titulo: "Descripción", ancho: 46, align: "l" }, { titulo: "Cant.", ancho: 10, align: "c" }, { titulo: "P. Unitario", ancho: 15, align: "r" }, { titulo: "Subtotal", ancho: 15, align: "r" }], filas, marcaAgua: emp.fondoCarta || emp.logo }),
      totalesHtml(tot), sonHtml(numeroEnLetras(total)),
      ...(c.glosa ? [notaHtml(c.glosa, "Observaciones:")] : []),
      notaHtml("Cotización sujeta a disponibilidad de stock. Precios en Bolivianos (Bs). No constituye factura."),
    ],
  });
}

export type NotaCDDatos = { tipo: string; notaNo: string; fecha: string; cliente: string; nit: string; facturaNo: string; fechaFactura: string; glosa: string; descuento: number; items: { codigo?: string; nombre?: string; lote?: string; cantidad: number; precio: number }[] };

/** Nota de crédito / débito (documento de devolución, no fiscal en esta vista). */
export function htmlNotaCDCarta(d: NotaCDDatos, emp: EmpresaCarta): string {
  const dec = emp.decimales;
  const items = d.items.filter((i) => Number(i.cantidad) !== 0);
  const sub = items.reduce((s, i) => s + i.cantidad * i.precio, 0), total = Math.max(0, sub - d.descuento);
  const tipo = /d[eé]bito/i.test(d.tipo) ? "NOTA DE DÉBITO" : "NOTA DE CRÉDITO";
  return informeCartaHtml({
    emp, titulo: tipo, tituloVentana: tipo, identificacion: [[tipo.replace("NOTA DE ", "NOTA ") + " N°:", d.notaNo || "Por asignar"]], pie: emp.footer || "",
    cuerpo: [
      datosHtml({ izq: [["CLIENTE:", d.cliente || "-"], ["NIT/CI/CEX:", d.nit || "-"], ["FECHA NOTA:", d.fecha || "-"]], der: [["FACTURA ORIG.:", d.facturaNo || "-"], ["FECHA FACTURA:", d.fechaFactura || "-"]] }),
      tablaHtml({ columnas: [{ titulo: "Código", ancho: 14 }, { titulo: "Producto", ancho: 38, align: "l" }, { titulo: "Lote", ancho: 12, align: "c" }, { titulo: "Cantidad", ancho: 10, align: "r" }, { titulo: "P. Unit.", ancho: 13, align: "r" }, { titulo: "Subtotal", ancho: 13, align: "r" }],
        filas: items.map((i) => [i.codigo || "-", i.nombre || "-", i.lote || "-", f2(i.cantidad), f2(i.precio, dec), f2(i.cantidad * i.precio, dec)]), vacio: "Sin artículos", marcaAgua: emp.fondoCarta || emp.logo }),
      totalesHtml([["SUBTOTAL:", "Bs. " + f2(sub, dec)], ["DESCUENTO:", "Bs. " + f2(d.descuento, dec)], ["TOTAL:", "Bs. " + f2(total, dec), { grande: true }]]),
      sonHtml(numeroEnLetras(total)),
      notaHtml(d.glosa || "Devolución de productos", "Observación:"),
    ],
  });
}
