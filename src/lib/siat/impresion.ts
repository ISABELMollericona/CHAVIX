/** Impresión de factura / nota de venta (port de facturas/ticket.blade.php, letter.blade.php y textoPlano). */
import QRCode from "qrcode";
import { q, sql } from "./db";
import { cargarFactura } from "./factura-datos";
import { datosEmpresaImpresion } from "./empresa-impresion";
import { numeroEnLetras } from "./letras";
import { urlQr } from "./config";
import { num, round } from "./numeros";

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const f2 = (n: number, d = 2) => n.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });

export type DocImpresion = Awaited<ReturnType<typeof cargarDocumento>>;

export async function cargarDocumento(id: number) {
  const d = await cargarFactura(id);
  if (!d) return null;
  const { f, xml } = d;
  const emp = await datosEmpresaImpresion();
  const numeroDoc = (f.numeroFactura ?? "").trim().toUpperCase();
  const esNotaVenta = numeroDoc.startsWith("NV-") || (numeroDoc === "" && !f.cuf && !f.estadoSiat && f.estado !== "PENDIENTE_SIAT");
  const [sf] = await q<{ mensaje_error: string | null; codigo_error_siat: string | null; codigo_emision: number | null }>(
    sql`SELECT mensaje_error, codigo_error_siat, codigo_emision FROM siat_facturas WHERE id_factura = ${id} ORDER BY id DESC LIMIT 1`);
  const detalles = xml.detalles.map((x) => {
    const bruto = x.cantidad * x.precioUnitario;
    const subt = round(bruto - x.descuentoValor, 2);
    return { codigo: x.producto?.codigo ?? x.idProducto, nombre: x.producto?.nombreComercial ?? "Producto", unidad: x.producto?.unidadCodigoSiat ?? "Unidad", cantidad: x.cantidad, precio: x.precioUnitario, descuento: x.descuentoValor, subtotal: subt };
  });
  const total = num(f.total);
  const fueraDeLinea = f.codigoEmisionSiat === 2 || sf?.codigo_emision === 2;
  return { f, xml, emp, esFactura: !esNotaVenta, esNotaVenta, detalles, total, letras: numeroEnLetras(total), sf, fueraDeLinea,
    numeroImpreso: String(esNotaVenta ? f.id : xml.numeroSiat).padStart(7, "0"),
    fecha: (f.fechaEmision ?? f.createdAt) ? new Date((f.fechaEmision ?? f.createdAt) as Date) : null };
}

const fechaBo = (d: Date | null) => (d ? new Date(d.getTime() - 4 * 3600_000).toISOString().replace("T", " ").slice(0, 16).replace(/(\d{4})-(\d\d)-(\d\d)/, "$3/$2/$1") : "No registrada");

async function qrDataUri(doc: NonNullable<DocImpresion>): Promise<string | null> {
  const { f, emp } = doc;
  if (!doc.esFactura || !f.cuf || !emp.nit) return null;
  const t = f.fechaEmision ? new Date(f.fechaEmision.getTime() - 4 * 3600_000).toISOString().replace(/\D/g, "").slice(0, 14) : "";
  const url = `${urlQr()}?nit=${emp.nit}&cuf=${encodeURIComponent(f.cuf)}&numero=${f.numeroFacturaCafc ?? doc.xml.numeroSiat}&t=${t}`;
  return QRCode.toDataURL(url, { margin: 0, width: 180 });
}

export function urlQrFactura(doc: NonNullable<DocImpresion>) {
  const { f, emp } = doc;
  const t = f.fechaEmision ? new Date(f.fechaEmision.getTime() - 4 * 3600_000).toISOString().replace(/\D/g, "").slice(0, 14) : "";
  return `${urlQr()}?nit=${emp.nit}&cuf=${encodeURIComponent(f.cuf ?? "")}&numero=${f.numeroFacturaCafc ?? doc.xml.numeroSiat}&t=${t}`;
}

const LEY = "ESTA FACTURA CONTRIBUYE AL DESARROLLO DEL PAÍS, EL USO ILÍCITO SERÁ SANCIONADO PENALMENTE DE ACUERDO A LEY";
const LEY_OFF = "Este documento es la Representación Gráfica de un Documento Fiscal Digital emitido fuera de línea, verifique su envío con su proveedor o en la página web www.impuestos.gob.bo";
const LEY_ON = "Este documento es la Representación Gráfica de un Documento Fiscal Digital emitido en una modalidad de facturación en línea";

function bannerSiat(doc: NonNullable<DocImpresion>) {
  const { f, sf } = doc;
  if (f.estadoSiat === "VALIDADA") return `<div style="background:#d1fae5;border-left:4px solid #10b981;padding:6px"><strong>ENVIADO A IMPUESTOS (SIAT)</strong><br>Estado: ${esc(f.estadoSiat)}<br>Código Recepción: ${esc(f.codigoRecepcion ?? "N/A")}</div>`;
  if (["PENDIENTE_OFFLINE", "PENDIENTE_SIAT", "FUERA_DE_LINEA", "EN_PAQUETE", "ENVIADA", "ACEPTADA"].includes(f.estadoSiat ?? "") || f.estado === "PENDIENTE_SIAT")
    return `<div style="background:#ffedd5;border-left:4px solid #f97316;padding:6px"><strong>EMITIDA FUERA DE LÍNEA — PENDIENTE DE ENVÍO POR PAQUETE</strong><br>Estado: ${esc(f.estadoSiat)}<br>La factura es válida y su CUF es definitivo. Se enviará a SIAT en un paquete al cerrarse la contingencia.</div>`;
  if (f.estadoSiat && f.estadoSiat !== "PENDIENTE")
    return `<div style="background:#fee2e2;border-left:4px solid #ef4444;padding:6px"><strong>ERROR AL ENVIAR A IMPUESTOS</strong><br>Estado: ${esc(f.estadoSiat)}<br>${sf?.mensaje_error ? `<strong>Detalle:</strong> ${esc(sf.mensaje_error)}` : ""}${sf?.codigo_error_siat ? `<br>Código error SIAT: ${esc(sf.codigo_error_siat)}` : ""}</div>`;
  return `<div style="background:#fef3c7;border-left:4px solid #f59e0b;padding:6px"><strong>PENDIENTE DE PROCESAMIENTO</strong><br>La factura aún no ha sido enviada a SIAT</div>`;
}

/** HTML de la vista ticket (rollo térmico). */
export async function htmlTicket(doc: NonNullable<DocImpresion>, o: { paraPdf?: boolean; anchoMm?: number } = {}) {
  const { f, emp, esFactura, esNotaVenta, detalles, total } = doc;
  const dec = emp.decimales;
  const cuf = f.cuf ?? "";
  const qr = o.paraPdf || esFactura ? await qrDataUri(doc).catch(() => null) : null;
  let subtotalGeneral = 0, descGeneral = 0;
  const items = detalles.map((d) => {
    subtotalGeneral += d.subtotal + d.descuento; descGeneral += d.descuento;
    return `<div style="font-size:10px;margin-bottom:4px;border-bottom:1px dotted #000;padding-bottom:3px"><div><strong>${esc(d.codigo)} - ${esc(d.nombre)}</strong></div><div><strong>Unidad de Medida: ${esc(d.unidad)}</strong></div>
<table style="width:100%"><tr><td>${f2(d.cantidad)} <strong>X</strong> ${f2(d.precio, dec)} - ${f2(d.descuento, dec)}</td><td style="text-align:right"><strong>${f2(d.subtotal, dec)}</strong></td></tr></table></div>`;
  }).join("");
  const descTotal = descGeneral + num(f.descuentoValor);
  const fila = (l: string, v: number) => `<tr><td style="width:68%"><strong>${l}</strong></td><td><strong>Bs</strong></td><td style="text-align:right"><strong>${f2(v, dec)}</strong></td></tr>`;
  const nitImpreso = f.clienteNitCi || doc.xml.cliente?.nit_ci || "1";
  const anulada = f.estado === "ANULADA" ? `<div style="text-align:center;font-weight:bold;font-size:14px;margin:4px 0">*** ANULADA ***</div>${f.motivoAnulacion ? `<div style="text-align:center;font-size:10px">MOTIVO: ${esc(f.motivoAnulacion)}</div>` : ""}<hr>` : "";
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esNotaVenta ? "Nota de venta" : "Factura"} ${doc.numeroImpreso}</title>
<style>@page{margin:2mm}body{font-family:Arial,Helvetica,sans-serif;font-size:11px;width:${o.anchoMm ?? 80}mm;margin:0 auto;padding:2mm;color:#000}hr{border:0;border-top:1px dashed #000;margin:4px 0}table{border-collapse:collapse}.c{text-align:center}.no-print{margin-top:12px;font-size:9px}@media print{.no-print{display:none}}@media screen and (max-width:1023.98px){body{width:auto;max-width:${o.anchoMm ?? 80}mm;box-sizing:border-box;overflow-wrap:anywhere}img{max-width:100%;height:auto}table{max-width:100%}.no-print{position:sticky;bottom:0;background:#fff;padding:6px 0}.no-print button{min-height:44px;min-width:140px;font-size:16px}}</style></head><body>
<div class="c"><h2 style="margin:0"><strong>${esNotaVenta ? "NOTA DE VENTA" : "FACTURA"}</strong></h2>${esFactura ? '<p style="font-size:10px;margin:0 0 4px"><strong>(Con Derecho a Crédito Fiscal)</strong></p>' : ""}
<p style="font-size:11px;font-weight:700;margin:0 0 2px">${esc(emp.nombre)}</p><p style="margin:0"><strong>Sucursal No. ${esc(emp.sucursalNumero)}</strong></p><p style="margin:0"><strong>No. Punto de Venta ${f.codigoPuntoVenta ?? 0}</strong></p>
${emp.direccion ? `<p style="font-size:10px;margin:2px 0 0"><strong>${esc(emp.direccion)}</strong></p>` : ""}${emp.telefono ? `<p style="font-size:10px;margin:0"><strong>Tel. ${esc(emp.telefono)}</strong></p>` : ""}${emp.ciudad ? `<p style="font-size:10px;margin:0"><strong>${esc(emp.ciudad)} - Bolivia</strong></p>` : ""}</div><hr>
<div class="c"><strong>NIT: ${esc(emp.nit)}</strong><br><strong>${esNotaVenta ? "NOTA DE VENTA N°:" : "FACTURA N°:"} ${doc.numeroImpreso}</strong></div>
${esFactura ? (cuf ? `<div style="font-size:10px"><strong>CÓD. AUTORIZACIÓN:</strong><div style="word-break:break-all;font-size:9px">${esc(cuf)}</div></div>` : `<div class="c"><strong>SIAT: PENDIENTE DE AUTORIZACIÓN</strong></div>`) : ""}<hr>
<div><strong>NOMBRE/RAZÓN SOCIAL:</strong> <strong>${esc(f.clienteNombre ?? doc.xml.cliente?.nombre ?? "CONSUMIDOR FINAL")}</strong></div><div><strong>NIT/CI/CEX:</strong> <strong>${esc(nitImpreso)}</strong></div>
${f.nitInvalido ? '<div class="c"><strong>NIT NO VÁLIDO</strong></div>' : ""}${doc.xml.cliente?.complemento ? `<div><strong>COMPLEMENTO:</strong> ${esc(doc.xml.cliente.complemento)}</div>` : ""}
<div><strong>COD. CLIENTE:</strong> <strong>${esc(nitImpreso)}</strong></div><div><strong>FECHA DE EMISIÓN:</strong> <strong>${fechaBo(doc.fecha)}</strong></div><hr>${anulada}
<div class="c" style="font-weight:bold">DETALLE</div>${items}<hr>
<table style="width:100%">${fila("SUBTOTAL", subtotalGeneral)}${fila("DESCUENTO", descTotal)}${fila("TOTAL", total)}${fila("MONTO A PAGAR", total)}${esFactura ? fila("IMPORTE BASE CRÉDITO FISCAL", total) : ""}</table><hr>
<div class="c" style="font-size:10px"><strong>Son: ${esc(doc.letras)}</strong></div><hr>
${esFactura ? `<div class="c" style="font-size:10px"><strong>${LEY}</strong></div>${f.leyendaSeleccionada ? `<div class="c" style="font-size:9px;margin:6px 0"><strong>${esc(f.leyendaSeleccionada)}</strong></div>` : ""}
<div class="c" style="font-size:9px;font-style:italic;margin:6px 0"><strong>"${doc.fueraDeLinea ? LEY_OFF : LEY_ON}"</strong></div>${qr ? `<div class="c"><img src="${qr}" alt="QR SIAT" style="width:80px;height:80px"></div>` : ""}` : ""}
${esFactura && !o.paraPdf ? `<div class="no-print">${bannerSiat(doc)}</div>` : ""}<div class="c" style="font-size:10px;margin:6px 0"><strong>${esc(emp.footer)}</strong></div>
${o.paraPdf ? "" : `<div class="no-print c"><button onclick="window.print()">Imprimir</button></div><script>if(new URLSearchParams(location.search).get('autoprint')==='1')setTimeout(()=>window.print(),400)</script>`}
</body></html>`;
}

/** HTML tamaño carta (versión simplificada de letter.blade.php: mismos datos fiscales y totales). */
export async function htmlCarta(doc: NonNullable<DocImpresion>) {
  const { f, emp, esFactura, esNotaVenta, detalles, total } = doc;
  const dec = emp.decimales;
  const qr = await qrDataUri(doc).catch(() => null);
  const filas = detalles.map((d) => `<tr><td>${esc(d.codigo)}</td><td>${esc(d.nombre)}</td><td>${esc(d.unidad)}</td><td style="text-align:right">${f2(d.cantidad)}</td><td style="text-align:right">${f2(d.precio, dec)}</td><td style="text-align:right">${f2(d.descuento, dec)}</td><td style="text-align:right">${f2(d.subtotal, dec)}</td></tr>`).join("");
  const sub = detalles.reduce((s, d) => s + d.subtotal + d.descuento, 0), desc = detalles.reduce((s, d) => s + d.descuento, 0) + num(f.descuentoValor);
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esNotaVenta ? "Nota de venta" : "Factura"} ${doc.numeroImpreso}</title>
<style>@page{size:letter;margin:12mm}body{font-family:Arial,sans-serif;font-size:12px;max-width:190mm;margin:0 auto;color:#000}table{border-collapse:collapse;width:100%}th,td{padding:4px 6px}th{background:#eee;border-bottom:1px solid #000;text-align:left}td{border-bottom:1px solid #ddd}.h{display:flex;justify-content:space-between;gap:12px}.no-print{margin:10px 0}@media print{.no-print{display:none}}@media screen and (max-width:1023.98px){body{max-width:100%;box-sizing:border-box;padding:8px;font-size:13px;overflow-wrap:anywhere}.h{flex-wrap:wrap}.h>div{max-width:100%!important}table:not([style*="60mm"]){display:block;overflow-x:auto;white-space:nowrap}table[style*="60mm"]{width:100%!important;max-width:100%}img{max-width:100%;height:auto}.no-print{position:sticky;bottom:0;background:#fff;padding:6px 0}.no-print button{min-height:44px;min-width:140px;font-size:16px}}</style></head><body>
<div class="h"><div><h2 style="margin:0">${esc(emp.nombre)}</h2><div>Sucursal No. ${esc(emp.sucursalNumero)} · Punto de Venta ${f.codigoPuntoVenta ?? 0}</div><div>${esc(emp.direccion)}</div><div>Tel. ${esc(emp.telefono)} ${esc(emp.ciudad)}</div></div>
<div style="text-align:right"><h1 style="margin:0">${esNotaVenta ? "NOTA DE VENTA" : "FACTURA"}</h1>${esFactura ? "<div>(Con Derecho a Crédito Fiscal)</div>" : ""}<div><b>NIT:</b> ${esc(emp.nit)}</div><div><b>N°:</b> ${doc.numeroImpreso}</div>${esFactura ? `<div style="word-break:break-all;max-width:75mm"><b>CÓD. AUTORIZACIÓN:</b> ${esc(f.cuf ?? "PENDIENTE")}</div>` : ""}</div></div><hr>
<div><b>Fecha de emisión:</b> ${fechaBo(doc.fecha)}</div><div><b>Nombre/Razón social:</b> ${esc(f.clienteNombre ?? doc.xml.cliente?.nombre ?? "CONSUMIDOR FINAL")}</div><div><b>NIT/CI/CEX:</b> ${esc(f.clienteNitCi ?? doc.xml.cliente?.nit_ci ?? "1")} ${f.nitInvalido ? "<b>(NIT NO VÁLIDO)</b>" : ""}</div>
${f.estado === "ANULADA" ? '<h2 style="text-align:center;color:#b00">*** ANULADA ***</h2>' : ""}
<table style="margin-top:8px"><thead><tr><th>Código</th><th>Descripción</th><th>Unidad</th><th>Cant.</th><th>P. Unit.</th><th>Desc.</th><th>Subtotal</th></tr></thead><tbody>${filas}</tbody></table>
<table style="width:60mm;margin-left:auto;margin-top:8px"><tr><td>SUBTOTAL Bs</td><td style="text-align:right">${f2(sub, dec)}</td></tr><tr><td>DESCUENTO Bs</td><td style="text-align:right">${f2(desc, dec)}</td></tr><tr><td><b>TOTAL Bs</b></td><td style="text-align:right"><b>${f2(total, dec)}</b></td></tr>${esFactura ? `<tr><td>IMPORTE BASE CRÉDITO FISCAL Bs</td><td style="text-align:right">${f2(total, dec)}</td></tr>` : ""}</table>
<div style="margin-top:8px"><b>Son:</b> ${esc(doc.letras)}</div>
${esFactura ? `<div class="h" style="margin-top:12px;align-items:flex-end"><div style="font-size:11px"><b>${LEY}</b><br><i>"${doc.fueraDeLinea ? LEY_OFF : LEY_ON}"</i>${f.leyendaSeleccionada ? `<br>${esc(f.leyendaSeleccionada)}` : ""}</div>${qr ? `<img src="${qr}" style="width:30mm;height:30mm">` : ""}</div>` : ""}
<div class="no-print">${esFactura ? bannerSiat(doc) : ""}<button onclick="window.print()">Imprimir</button></div></body></html>`;
}

/** Texto plano de 40 columnas (FacturasController::imprimirPlano). */
export function textoPlano(doc: NonNullable<DocImpresion>) {
  const { f, emp, esFactura, esNotaVenta } = doc;
  const L: string[] = [];
  L.push(esNotaVenta ? "              NOTA DE VENTA" : "              Factura");
  if (esFactura) L.push("    (Con Derecho a Credito Fiscal)");
  L.push("     " + emp.nombre, "     " + (emp.sucursalNumero === "0" ? "CASA MATRIZ" : "SUCURSAL " + emp.sucursalNumero), "   " + emp.direccion, "   NIT: " + emp.nit);
  L.push("Fecha Emision: " + fechaBo(doc.fecha), "Factura N: " + doc.numeroImpreso, "Cod. Autorizacion: " + (f.cuf ?? ""));
  const cn = f.clienteNombre ?? doc.xml.cliente?.nombre ?? "S/N", cd = f.clienteNitCi ?? doc.xml.cliente?.nit_ci ?? "S/N";
  L.push("Cliente: " + cn, "NIT: " + cd, "Cod. Cliente: " + cd, "-".repeat(40), "Descripcion           Cant P.Unit  Subt", "-".repeat(40));
  for (const d of doc.detalles) L.push(d.nombre.slice(0, 18).padEnd(20) + " " + String(d.cantidad).padStart(4) + " " + f2(d.precio).padStart(7) + " " + f2(d.subtotal).padStart(7));
  L.push("-".repeat(40), "TOTAL: " + ("Bs " + f2(doc.total)).padStart(30), "-".repeat(40), "         Gracias por su compra!");
  return L.join("\n");
}
