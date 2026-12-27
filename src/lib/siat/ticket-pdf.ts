/** Port de TicketPdfService: PDF formato ticket (rollo térmico) de una factura / nota de venta, con pdf-lib (sin DomPDF). */
import { LineCapStyle, PDFDocument, StandardFonts, rgb, type PDFFont } from "pdf-lib";
import QRCode from "qrcode";
import { cargarDocumento, urlQrFactura } from "./impresion";
import { generarCartaPdfDeDocumento } from "./carta-pdf";
import { xmlDeFactura } from "./emision";
import type { Adjunto } from "@/lib/mail/enviar";

const MM = 2.83465;
// Diseño a 80 mm (medidas del ticket del sistema anterior); otros anchos se escalan proporcionalmente
const ANCHO = 226.772, MX = 11.339, DER = ANCHO - MX, UTIL = DER - MX, COL_CLIENTE = 129.713, COL_BS = 150.123;
const LEY = "ESTA FACTURA CONTRIBUYE AL DESARROLLO DEL PAÍS, EL USO ILÍCITO SERÁ SANCIONADO PENALMENTE DE ACUERDO A LEY";
const f2 = (n: number, d = 2) => n.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
// Las fuentes estándar solo codifican WinAnsi: se descartan caracteres fuera de ese rango
const w = (s: string) => s.replace(/[^\x20-\x7E\u00A0-\u00FF]/g, "?");

function envolver(texto: string, font: PDFFont, size: number, ancho: number): string[] {
  const out: string[] = []; let linea = "";
  for (const p of w(texto).split(/\s+/)) {
    const t = linea ? linea + " " + p : p;
    if (font.widthOfTextAtSize(t, size) <= ancho) { linea = t; continue; }
    if (linea) out.push(linea);
    linea = p;
    // palabra más ancha que la línea: se parte
    while (font.widthOfTextAtSize(linea, size) > ancho && linea.length > 1) {
      let n = linea.length - 1;
      while (n > 1 && font.widthOfTextAtSize(linea.slice(0, n), size) > ancho) n--;
      out.push(linea.slice(0, n)); linea = linea.slice(n);
    }
  }
  if (linea) out.push(linea);
  return out;
}

export async function generarTicketPdf(idFactura: number): Promise<Uint8Array> {
  const doc = await cargarDocumento(idFactura);
  if (!doc) throw new Error(`Factura ${idFactura} no encontrada`);
  const { f, emp, esFactura, esNotaVenta, detalles } = doc;
  const dec = emp.decimales, valida = esFactura && !doc.rechazada;
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([ANCHO, 1000]); // el alto definitivo se fija al final, según el contenido
  const fuente = (n: StandardFonts) => pdf.embedFont(n);
  const times = await fuente(StandardFonts.TimesRomanBold), mono = await fuente(StandardFonts.CourierBold), monoReg = await fuente(StandardFonts.Courier),
    monoIt = await fuente(StandardFonts.CourierBoldOblique), neg = await fuente(StandardFonts.HelveticaBold), reg = await fuente(StandardFonts.Helvetica);
  let y = 0; // se escribe hacia abajo desde 0
  const texto = (t: string, x: number, base: number, size: number, font: PDFFont) => page.drawText(w(t), { x, y: base, size, font, color: rgb(0, 0, 0) });
  const derecha = (t: string, x: number, base: number, size: number, font: PDFFont) => texto(t, x - font.widthOfTextAtSize(w(t), size), base, size, font);
  const centrado = (t: string, size = 7.5, font: PDFFont = mono) => {
    for (const l of envolver(t, font, size, UTIL)) { y -= size + 1.5; texto(l, (ANCHO - font.widthOfTextAtSize(l, size)) / 2, y, size, font); }
  };
  const izquierda = (t: string, size: number, font: PDFFont) => { for (const l of envolver(t, font, size, UTIL)) { y -= size + 0.8; texto(l, MX, y, size, font); } };
  const sep = (punteado = false) => {
    y -= 4;
    page.drawLine({ start: { x: MX, y }, end: { x: DER, y }, thickness: 0.75, dashArray: punteado ? [0.01, 2.26] : [2.24, 2.24], lineCap: punteado ? LineCapStyle.Round : LineCapStyle.Butt });
    y -= 2;
  };
  // Dato del cliente: etiqueta alineada a la derecha y valor en la segunda columna
  const dato = (etiqueta: string, valor: string) => {
    const lineas = envolver(valor, reg, 7.5, DER - COL_CLIENTE);
    y -= 12.5; derecha(etiqueta, COL_CLIENTE - 3.5, y, 7.5, neg);
    lineas.forEach((l, i) => { if (i) y -= 9; texto(l, COL_CLIENTE, y, 7.5, reg); });
  };
  const total = (etiqueta: string, v: number, size = 8.2) => {
    y -= 11.15; derecha(etiqueta, COL_BS, y, size, neg); texto("Bs", COL_BS, y, 8.2, neg); derecha(f2(v, dec), DER, y, 8.2, neg);
  };

  y -= 4; centrado(esNotaVenta ? "NOTA DE VENTA" : "FACTURA", 12, times);
  if (doc.rechazada) { centrado("NO VÁLIDO - RECHAZADO POR IMPUESTOS (SIN)", 8.2, neg); centrado("NO ENTREGAR - SIN CRÉDITO FISCAL", 7.5, neg); }
  else if (esFactura) centrado("(Con Derecho a Crédito Fiscal)");
  y -= 3; centrado(emp.nombre, 8.2, neg);
  if (emp.razonSocial && emp.razonSocial !== emp.nombre) centrado(emp.razonSocial);
  centrado(`Sucursal No. ${emp.sucursalNumero}`, 8.2); centrado(`No. Punto de Venta ${f.codigoPuntoVenta ?? 0}`, 8.2);
  if (emp.direccion) centrado(emp.direccion);
  if (emp.telefono) centrado("Tel. " + emp.telefono);
  if (emp.ciudad) centrado(emp.ciudad + " - Bolivia");
  sep();
  y -= 1; centrado("NIT: " + emp.nit, 8.2); centrado(`${esNotaVenta ? "NOTA DE VENTA N°:" : "FACTURA N°:"} ${doc.numeroImpreso}`, 8.2);
  if (valida) {
    const etiqueta = "CÓD. AUTORIZACIÓN:";
    if (!f.cuf) { centrado(etiqueta, 6); centrado("PENDIENTE DE AUTORIZACIÓN", 8.2); }
    else {
      const cuf = w(f.cuf), porLinea = 40;
      const inicio = cuf.slice(0, Math.max(0, cuf.length - porLinea));
      centrado(`${etiqueta} ${inicio}`, 6); if (cuf.length > inicio.length) centrado(cuf.slice(inicio.length), 8.2);
    }
  }
  sep();
  const nit = String(f.clienteNitCi || doc.xml.cliente?.nit_ci || "1");
  y -= 1;
  dato("NOMBRE/RAZÓN SOCIAL:", f.clienteNombre ?? doc.xml.cliente?.nombre ?? "CONSUMIDOR FINAL");
  dato("NIT:", nit);
  if (doc.xml.cliente?.complemento) dato("COMPLEMENTO:", String(doc.xml.cliente.complemento));
  dato("COD. CLIENTE:", nit);
  const fch = doc.fecha ? new Date(doc.fecha.getTime() - 4 * 3600_000) : null;
  const p2 = (n: number) => String(n).padStart(2, "0");
  dato("FECHA DE EMISIÓN:", fch ? `${p2(fch.getUTCDate())}/${p2(fch.getUTCMonth() + 1)}/${fch.getUTCFullYear()} ${p2(fch.getUTCHours() % 12 || 12)}:${p2(fch.getUTCMinutes())} ${fch.getUTCHours() < 12 ? "AM" : "PM"}` : "No registrada");
  if (f.nitInvalido) { y -= 2; centrado("NIT NO VÁLIDO", 8.2); }
  y -= 2; sep();
  if (f.estado === "ANULADA") { centrado("*** ANULADA ***", 11, neg); sep(); }
  y -= 2; centrado("DETALLE", 8.2, neg);
  y -= 3;
  let sub = 0, desc = 0;
  for (const d of detalles) {
    sub += d.subtotal + d.descuento; desc += d.descuento;
    izquierda(`${d.codigo} - ${d.nombre}`, 7.5, neg); izquierda("Unidad de Medida: " + d.unidad, 7.5, mono);
    y -= 7.8;
    let x = MX;
    for (const [t, font] of [[`${f2(d.cantidad)} `, monoReg], ["X", mono], [` ${f2(d.precio, dec)} - ${f2(d.descuento, dec)}`, monoReg]] as const) {
      texto(t, x, y, 7.5, font); x += font.widthOfTextAtSize(t, 7.5);
    }
    derecha(f2(d.subtotal, dec), DER, y, 7.5, mono);
    sep(true);
  }
  y += 2; sep();
  total("SUBTOTAL", sub); total("DESCUENTO", desc + Number(f.descuentoValor ?? 0)); total("TOTAL", doc.total); total("MONTO A PAGAR", doc.total);
  if (valida) total("IMPORTE BASE CRÉDITO FISCAL", doc.total, 6.8);
  y -= 2; sep(); y -= 1; centrado("Son: " + doc.letras); sep();
  if (valida) {
    y -= 1; centrado(LEY);
    if (f.leyendaSeleccionada && f.leyendaSeleccionada.trim() !== LEY) { y -= 3; centrado(f.leyendaSeleccionada, 6.8); }
    y -= 4; centrado(`"${doc.fueraDeLinea ? "Este documento es la Representación Gráfica de un Documento Fiscal Digital emitido fuera de línea, verifique su envío con su proveedor o en la página web www.impuestos.gob.bo"
      : "Este documento es la Representación Gráfica de un Documento Fiscal Digital emitido en una modalidad de facturación en línea"}"`, 6.8, monoIt);
    if (f.cuf && emp.nit) {
      const png = await QRCode.toBuffer(urlQrFactura(doc), { margin: 0, width: 240 });
      const img = await pdf.embedPng(png); const s = 60;
      y -= s + 7; page.drawImage(img, { x: (ANCHO - s) / 2, y, width: s, height: s });
    }
  }
  if (emp.footer) { y -= 3; centrado(emp.footer); }

  // La hoja termina justo después del último elemento (sin espacio en blanco en el rollo)
  const alto = MX - y;
  page.setSize(ANCHO, alto);
  page.translateContent(0, alto);
  const escala = (emp.anchoMm * MM) / ANCHO;
  if (Math.abs(escala - 1) > 0.001) page.scale(escala, escala);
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
