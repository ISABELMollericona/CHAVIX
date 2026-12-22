/** Port de TicketPdfService: PDF formato ticket (rollo térmico) de una factura / nota de venta, con pdf-lib (sin DomPDF). */
import { PDFDocument, StandardFonts, rgb, type PDFFont } from "pdf-lib";
import QRCode from "qrcode";
import { cargarDocumento, urlQrFactura } from "./impresion";
import { generarCartaPdfDeDocumento } from "./carta-pdf";
import { xmlDeFactura } from "./emision";
import type { Adjunto } from "@/lib/mail/enviar";

const MM = 2.83465;
const LEY = "ESTA FACTURA CONTRIBUYE AL DESARROLLO DEL PAÍS, EL USO ILÍCITO SERÁ SANCIONADO PENALMENTE DE ACUERDO A LEY";
const f2 = (n: number, d = 2) => n.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
// Helvetica estándar solo codifica WinAnsi: se descartan caracteres fuera de ese rango
const w = (s: string) => s.replace(/[^\x20-\x7E\u00A0-\u00FF]/g, "?");

function envolver(texto: string, font: PDFFont, size: number, ancho: number): string[] {
  const out: string[] = []; let linea = "";
  for (const p of w(texto).split(/\s+/)) {
    const t = linea ? linea + " " + p : p;
    if (font.widthOfTextAtSize(t, size) > ancho && linea) { out.push(linea); linea = p; } else linea = t;
  }
  if (linea) out.push(linea);
  return out;
}

export async function generarTicketPdf(idFactura: number): Promise<Uint8Array> {
  const doc = await cargarDocumento(idFactura);
  if (!doc) throw new Error(`Factura ${idFactura} no encontrada`);
  const { f, emp, esFactura, esNotaVenta, detalles } = doc;
  const ancho = emp.anchoMm * MM, alto = (340 + detalles.length * 7) * MM; // misma fórmula que el original
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([ancho, alto]);
  const reg = await pdf.embedFont(StandardFonts.Helvetica), neg = await pdf.embedFont(StandardFonts.HelveticaBold);
  const mx = 6, util = ancho - mx * 2;
  let y = alto - 10;
  const linea = (t: string, o: { size?: number; bold?: boolean; centro?: boolean } = {}) => {
    const size = o.size ?? 8, font = o.bold === false ? reg : neg;
    for (const l of envolver(t, font, size, util)) {
      const x = o.centro ? (ancho - font.widthOfTextAtSize(l, size)) / 2 : mx;
      page.drawText(l, { x, y: y - size, size, font, color: rgb(0, 0, 0) }); y -= size + 2;
    }
  };
  const par = (a: string, b: string, size = 8) => { page.drawText(w(a), { x: mx, y: y - size, size, font: neg }); const bw = neg.widthOfTextAtSize(w(b), size); page.drawText(w(b), { x: ancho - mx - bw, y: y - size, size, font: neg }); y -= size + 2; };
  const sep = () => { page.drawLine({ start: { x: mx, y: y - 2 }, end: { x: ancho - mx, y: y - 2 }, thickness: 0.5, dashArray: [2, 2] }); y -= 6; };

  linea(esNotaVenta ? "NOTA DE VENTA" : "FACTURA", { size: 12, centro: true });
  if (doc.rechazada) { linea("NO VÁLIDO - RECHAZADO POR IMPUESTOS (SIN)", { size: 8, centro: true }); linea("NO ENTREGAR - SIN CRÉDITO FISCAL", { size: 7, centro: true }); }
  else if (esFactura) linea("(Con Derecho a Crédito Fiscal)", { size: 7, centro: true });
  linea(emp.nombre, { size: 9, centro: true });
  linea(`Sucursal No. ${emp.sucursalNumero}`, { centro: true }); linea(`No. Punto de Venta ${f.codigoPuntoVenta ?? 0}`, { centro: true });
  if (emp.direccion) linea(emp.direccion, { size: 7, centro: true });
  if (emp.telefono) linea("Tel. " + emp.telefono, { size: 7, centro: true });
  if (emp.ciudad) linea(emp.ciudad + " - Bolivia", { size: 7, centro: true });
  sep();
  linea("NIT: " + emp.nit, { centro: true }); linea(`${esNotaVenta ? "NOTA DE VENTA N°:" : "FACTURA N°:"} ${doc.numeroImpreso}`, { centro: true });
  if (esFactura && !doc.rechazada) { linea("CÓD. AUTORIZACIÓN:", { size: 7 }); linea(f.cuf ?? "PENDIENTE DE AUTORIZACIÓN", { size: 6.5, bold: false }); }
  sep();
  linea("NOMBRE/RAZÓN SOCIAL: " + (f.clienteNombre ?? doc.xml.cliente?.nombre ?? "CONSUMIDOR FINAL"));
  linea("NIT/CI/CEX: " + (f.clienteNitCi || doc.xml.cliente?.nit_ci || "1"));
  if (f.nitInvalido) linea("NIT NO VÁLIDO", { centro: true });
  const fch = doc.fecha ? new Date(doc.fecha.getTime() - 4 * 3600_000).toISOString().replace("T", " ").slice(0, 16).replace(/(\d{4})-(\d\d)-(\d\d)/, "$3/$2/$1") : "No registrada";
  linea("FECHA DE EMISIÓN: " + fch); sep();
  if (f.estado === "ANULADA") { linea("*** ANULADA ***", { size: 11, centro: true }); sep(); }
  linea("DETALLE", { centro: true });
  let sub = 0, desc = 0;
  for (const d of detalles) {
    sub += d.subtotal + d.descuento; desc += d.descuento;
    linea(`${d.codigo} - ${d.nombre}`, { size: 7.5 }); linea("Unidad de Medida: " + d.unidad, { size: 7 });
    par(`${f2(d.cantidad)} X ${f2(d.precio, emp.decimales)} - ${f2(d.descuento, emp.decimales)}`, f2(d.subtotal, emp.decimales), 7.5);
  }
  sep();
  par("SUBTOTAL Bs", f2(sub, emp.decimales)); par("DESCUENTO Bs", f2(desc + Number(f.descuentoValor ?? 0), emp.decimales));
  par("TOTAL Bs", f2(doc.total, emp.decimales)); par("MONTO A PAGAR Bs", f2(doc.total, emp.decimales));
  if (esFactura && !doc.rechazada) par("IMPORTE BASE CRÉDITO FISCAL Bs", f2(doc.total, emp.decimales));
  sep(); linea("Son: " + doc.letras, { size: 7.5, centro: true }); sep();
  if (esFactura && !doc.rechazada) {
    linea(LEY, { size: 7, centro: true });
    if (f.leyendaSeleccionada) linea(f.leyendaSeleccionada, { size: 6.5, centro: true });
    linea('"' + (doc.fueraDeLinea ? "Este documento es la Representación Gráfica de un Documento Fiscal Digital emitido fuera de línea, verifique su envío con su proveedor o en la página web www.impuestos.gob.bo"
      : "Este documento es la Representación Gráfica de un Documento Fiscal Digital emitido en una modalidad de facturación en línea") + '"', { size: 6.5, centro: true, bold: false });
    if (f.cuf && emp.nit) {
      const png = await QRCode.toBuffer(urlQrFactura(doc), { margin: 0, width: 240 });
      const img = await pdf.embedPng(png); const s = 80;
      page.drawImage(img, { x: (ancho - s) / 2, y: y - s - 4, width: s, height: s }); y -= s + 8;
    }
  }
  if (emp.footer) linea(emp.footer, { size: 7, centro: true });
  return pdf.save();
}

/** Adjuntos de correo: XML fiscal (si hay) + PDF ticket. Falla si el PDF no se genera (el correo no sale incompleto). */
export async function adjuntosCorreo(idFactura: number, xml?: string | null, formato: "carta" | "ticket" = "carta"): Promise<Adjunto[]> {
  const out: Adjunto[] = [];
  const doc = await cargarDocumento(idFactura);
  if (!doc) throw new Error(`Factura ${idFactura} no encontrada`);
  const contenidoXml = xml ?? (doc.esFactura ? await xmlDeFactura(idFactura) : null);
  if (contenidoXml) out.push({ filename: `${doc.f.cuf || "F" + idFactura}.xml`, content: contenidoXml, contentType: "application/xml" });
  // Hoja carta (mismo diseño que letter.blade.php); formato "ticket" conserva el PDF de rollo
  const pdf = Buffer.from(formato === "ticket" ? await generarTicketPdf(idFactura) : await generarCartaPdfDeDocumento(doc));
  if (!pdf.subarray(0, 5).toString("latin1").startsWith("%PDF-")) throw new Error(`El PDF de la factura ${idFactura} no se generó correctamente.`);
  out.push({ filename: `Factura_${String(idFactura).padStart(7, "0")}.pdf`, content: pdf, contentType: "application/pdf" });
  return out;
}
