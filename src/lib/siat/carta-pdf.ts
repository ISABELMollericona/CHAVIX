/** PDF hoja carta desde el servidor (pdf-lib): mismo diseño que htmlCarta / letter.blade.php. */
import { PDFDocument, StandardFonts, degrees, rgb, type PDFFont, type PDFImage, type PDFPage } from "pdf-lib";
import QRCode from "qrcode";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { cargarDocumento, urlQrFactura, LEY, LEY_OFF, LEY_ON, type DocImpresion } from "./impresion";
import { mapearFormaPago } from "./xml-factura";
import { num } from "./numeros";

const MM = 2.83465, PX = 0.75;
const AZUL = rgb(0x35 / 255, 0x5a / 255, 0x93 / 255), NEGRO = rgb(0.07, 0.07, 0.07), GRIS = rgb(0.33, 0.33, 0.33), BLANCO = rgb(1, 1, 1);
const f2 = (n: number, d = 2) => n.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
// Helvetica estándar solo codifica WinAnsi
const w = (s: string) => String(s ?? "").replace(/[^\x20-\x7E\u00A0-\u00FF]/g, "?");

function envolver(texto: string, font: PDFFont, size: number, ancho: number): string[] {
  const out: string[] = []; let linea = "";
  const push = (p: string) => {
    // palabra más larga que el ancho: se parte por caracteres (como overflow-wrap:anywhere)
    while (font.widthOfTextAtSize(p, size) > ancho && p.length > 1) {
      let n = p.length - 1;
      while (n > 1 && font.widthOfTextAtSize(p.slice(0, n), size) > ancho) n--;
      if (linea) { out.push(linea); linea = ""; }
      out.push(p.slice(0, n)); p = p.slice(n);
    }
    const t = linea ? linea + " " + p : p;
    if (font.widthOfTextAtSize(t, size) > ancho && linea) { out.push(linea); linea = p; } else linea = t;
  };
  for (const p of w(texto).split(/\s+/).filter(Boolean)) push(p);
  if (linea) out.push(linea);
  return out.length ? out : [""];
}

async function incrustar(pdf: PDFDocument, src: string): Promise<PDFImage | null> {
  src = (src ?? "").trim();
  if (!src) return null;
  try {
    let b: Buffer;
    const m = /^data:image\/[a-z+.-]+;base64,(.+)$/i.exec(src);
    if (m) b = Buffer.from(m[1], "base64");
    else if (/^https?:/i.test(src) || src.startsWith("data:")) return null;
    else {
      // ruta relativa a /public (p. ej. images/logos/x.png), sin salir de esa carpeta
      const raiz = path.resolve(process.cwd(), "public"), ruta = path.resolve(raiz, src.replace(/^public\//, "").replace(/^\/+/, ""));
      if (!ruta.startsWith(raiz + path.sep)) return null;
      b = await readFile(ruta);
    }
    if (b[0] === 0x89 && b[1] === 0x50) return await pdf.embedPng(b);
    if (b[0] === 0xff && b[1] === 0xd8) return await pdf.embedJpg(b);
    return null;
  } catch { return null; }
}

export async function generarCartaPdfDeDocumento(doc: NonNullable<DocImpresion>): Promise<Uint8Array> {
  const { f, emp, esFactura, esNotaVenta, detalles, total } = doc;
  const dec = emp.decimales;
  const valida = esFactura && !doc.rechazada;
  const pdf = await PDFDocument.create();
  const reg = await pdf.embedFont(StandardFonts.Helvetica), neg = await pdf.embedFont(StandardFonts.HelveticaBold), ita = await pdf.embedFont(StandardFonts.HelveticaOblique);
  const PW = 8.5 * 72, PH = 11 * 72, ML = 15 * MM, MR = 15 * MM, MT = 12 * MM, MB = 10 * MM, CW = PW - ML - MR;
  let page: PDFPage = pdf.addPage([PW, PH]);
  let y = PH - MT;

  const txt = (t: string, x: number, yy: number, size: number, font: PDFFont = reg, color = NEGRO) => page.drawText(w(t), { x, y: yy, size, font, color });
  const centro = (t: string, size: number, font: PDFFont, yy: number, color = NEGRO, x0 = ML, ancho = CW) => txt(t, x0 + (ancho - font.widthOfTextAtSize(w(t), size)) / 2, yy, size, font, color);
  const der = (t: string, xDer: number, yy: number, size: number, font: PDFFont, color = NEGRO) => txt(t, xDer - font.widthOfTextAtSize(w(t), size), yy, size, font, color);

  const bo = (d: Date | null) => (d ? new Date(d.getTime() - 4 * 3600_000) : null);
  const fmt = (d: Date | null) => { const b = bo(d); if (!b) return "No registrada"; const p = (n: number) => String(n).padStart(2, "0"); return `${p(b.getUTCDate())}/${p(b.getUTCMonth() + 1)}/${b.getUTCFullYear()} ${p(b.getUTCHours())}:${p(b.getUTCMinutes())}:${p(b.getUTCSeconds())}`; };

  const logo = emp.incluirLogo ? await incrustar(pdf, emp.logo) : null;
  const marca = await incrustar(pdf, emp.fondoCarta || emp.logo);

  // ── Encabezado ──
  const top = y;
  let xTxt = ML;
  if (logo) {
    const s = Math.min(72 * PX / logo.width, 62 * PX / logo.height), lw = logo.width * s, lh = logo.height * s;
    page.drawImage(logo, { x: ML, y: top - lh, width: lw, height: lh }); xTxt = ML + lw + 12 * PX;
  }
  let yl = top - 7.5;
  const nombreSuc = emp.sucursalNumero === "0" ? "Casa Matriz" : "Sucursal " + emp.sucursalNumero;
  txt(emp.razonSocial.toUpperCase(), xTxt, yl, 7.5, neg); yl -= 10;
  if (emp.nombreNegocio && emp.nombreNegocio !== emp.razonSocial) { txt(emp.nombreNegocio.toUpperCase(), xTxt, yl, 7.5, neg); yl -= 10; }
  const meta = [nombreSuc, `Sucursal No. ${emp.sucursalNumero} · Punto de Venta ${f.codigoPuntoVenta ?? 0}`, emp.direccion, emp.ciudad ? emp.ciudad + ", Bolivia" : "", emp.telefono ? "Celular: " + emp.telefono : ""].filter(Boolean);
  yl -= 0;
  for (const m of meta) for (const l of envolver(m, reg, 6, CW - (xTxt - ML) - 154 - 22 * PX)) { txt(l, xTxt, yl, 6); yl -= 8.1; }

  const RW = 205 * PX, rx = PW - MR - RW, vx = rx + 95 * PX, vw = RW - 95 * PX;
  let yr = top - 6;
  const fila = (lab: string, val: string) => {
    txt(lab, rx, yr, 6, neg);
    const ls = envolver(val, reg, 6, vw);
    ls.forEach((l, i) => txt(l, vx, yr - i * 7.5, 6));
    yr -= ls.length * 7.5 + 3;
  };
  fila("NIT:", emp.nit);
  fila(esNotaVenta ? "NOTA DE VENTA N°:" : "FACTURA N°:", doc.numeroImpreso);
  if (valida) fila("COD. AUTORIZACIÓN:", f.cuf ?? "PENDIENTE DE SIAT");
  y = Math.min(yl, yr, top - (logo ? logo.height * Math.min(72 * PX / logo.width, 62 * PX / logo.height) : 0)) - 12 * PX;

  // ── Título ──
  y -= 8 * PX + 12; centro(esNotaVenta ? "NOTA DE VENTA" : "FACTURA", 12, neg, y); y -= 10 * PX;
  if (doc.rechazada) {
    const bw = 300, bh = 46, bx = ML + (CW - bw) / 2; const rojo = rgb(0.725, 0.11, 0.11);
    y -= 6; page.drawRectangle({ x: bx, y: y - bh, width: bw, height: bh, borderColor: rojo, borderWidth: 2 });
    centro("NO VÁLIDO", 9.75, neg, y - 13, rojo, bx, bw); centro("RECHAZADO POR IMPUESTOS (SIN)", 9.75, neg, y - 24, rojo, bx, bw); centro("NO ENTREGAR - SIN DERECHO A CRÉDITO FISCAL", 9.75, neg, y - 35, rojo, bx, bw); y -= bh + 8;
  } else if (valida) { y -= 7; centro("(Con Derecho a Crédito Fiscal)", 6.75, reg, y); y -= 8; }

  // ── Cliente ──
  const metodos: Record<number, string> = { 1: "Efectivo", 2: "Tarjeta Débito", 3: "Tarjeta Crédito", 4: "Cheque", 5: "Transferencia Bancaria", 6: "QR", 7: "Otro" };
  const nit = f.clienteNitCi || doc.xml.cliente?.nit_ci || "1";
  const par = (lab: string, val: string, x: number, yy: number) => { txt(lab, x, yy, 6, neg); txt(val, x + neg.widthOfTextAtSize(w(lab), 6) + 2, yy, 6); };
  const cx2 = ML + (CW + 18 * PX) / 2;
  y -= 10 * PX + 6;
  par("NOMBRE/RAZÓN SOCIAL:", f.clienteNombre ?? doc.xml.cliente?.nombre ?? "CONSUMIDOR FINAL", ML, y);
  par("FECHA DE EMISIÓN:", fmt(doc.fecha), cx2, y); y -= 9.9;
  par("NIT/CI/CEX:", String(nit), ML, y);
  if (f.nitInvalido) { const x0 = ML + neg.widthOfTextAtSize("NIT/CI/CEX:", 6) + reg.widthOfTextAtSize(w(" " + nit), 6) + 4, tw = neg.widthOfTextAtSize("NIT NO VÁLIDO", 5.6); page.drawRectangle({ x: x0, y: y - 2, width: tw + 4, height: 8, borderColor: NEGRO, borderWidth: 0.75 }); txt("NIT NO VÁLIDO", x0 + 2, y, 5.6, neg); }
  par("MÉTODO DE PAGO:", (metodos[mapearFormaPago(f.formaPago)] ?? "Efectivo").toUpperCase(), cx2, y); y -= 9.9;
  par("COMPLEMENTO:", doc.xml.cliente?.complemento ?? "", ML, y); y -= 24 * PX + 4;

  // ── Pie (alturas) ──
  const qrUrl = valida && f.cuf && emp.nit ? urlQrFactura(doc) : null;
  const leyendas: { t: string; size: number }[] = [];
  const modal = '"' + (doc.fueraDeLinea ? LEY_OFF : LEY_ON) + '"';
  const legal: { l: string; size: number; font: PDFFont }[] = [];
  if (valida) {
    for (const l of envolver(LEY, ita, 5.25, CW)) legal.push({ l, size: 5.25, font: ita });
    if (f.leyendaSeleccionada && f.leyendaSeleccionada.trim() !== LEY) for (const l of envolver(f.leyendaSeleccionada, ita, 5.25, CW)) legal.push({ l, size: 5.25, font: ita });
    for (const l of envolver(modal, ita, 4.9, CW)) legal.push({ l, size: 4.9, font: ita });
  }
  void leyendas;
  const QR = 28 * MM, rowH = qrUrl ? QR + 9 : 40, legalH = legal.length ? legal.length * 7.4 + 8 : 0, pieH = 13;
  const footH = pieH + 6 + rowH + 8 + legalH + 12;

  // ── Tabla ──
  const cols = [14, 42, 9, 13, 12, 10].map((p) => (p / 100) * CW);
  const xs = cols.map((_, i) => ML + cols.slice(0, i).reduce((a, b) => a + b, 0));
  const encabezado = () => {
    const h = 15; page.drawRectangle({ x: ML, y: y - h, width: CW, height: h, color: AZUL });
    const ths = ["CÓDIGO", "DESCRIPCIÓN", "CANT.", "P. UNITARIO", "DESCUENTO", "SUBTOTAL"];
    ths.forEach((t, i) => { const s = 5.6; if (i >= 3) der(t, xs[i] + cols[i] - 3.75, y - 10, s, neg, BLANCO); else centro(t, s, neg, y - 10, BLANCO, xs[i], cols[i]); });
    y -= h;
  };
  const tablaTop = y;
  const primeraPagina = page;
  if (marca) { const s = Math.min(145 * MM / marca.width, 82 * MM / marca.height), mw = marca.width * s, mh = marca.height * s; page.drawImage(marca, { x: ML + (CW - mw) / 2, y: tablaTop - mh, width: mw, height: mh, opacity: 0.24 }); }
  if (f.estado === "ANULADA") {
    const t = "ANULADO", size = 20 * MM, tw = neg.widthOfTextAtSize(t, size), a = (28 * Math.PI) / 180;
    const cx = PW / 2, cy = PH / 2, ox = -tw / 2, oy = -size * 0.35;
    page.drawText(t, { x: cx + ox * Math.cos(a) - oy * Math.sin(a), y: cy + ox * Math.sin(a) + oy * Math.cos(a), size, font: neg, color: rgb(0.753, 0.224, 0.169), opacity: 0.38, rotate: degrees(28) });
  }
  encabezado();
  for (const d of detalles) {
    const nombreFont = emp.nombresNegrita ? neg : reg;
    const lineasDesc = envolver(d.nombre, nombreFont, 6, cols[1] - 6);
    const extras = [`Unidad de medida: ${d.unidad}`, d.lote ? `Lote: ${d.lote}` : "", d.vencimiento ? `Venc: ${d.vencimiento}` : "", d.subtotal <= 0 && d.descuento > 0 ? "BONIFICACIÓN" : ""].filter(Boolean);
    const h = 3 + lineasDesc.length * 7.4 + extras.length * 6.6 + 1.5;
    if (y - h < MB + 4) { page = pdf.addPage([PW, PH]); y = PH - MT; encabezado(); }
    let ty = y - 1.5 - 5;
    txt(String(d.codigo), xs[0] + 3, ty, 5.6);
    lineasDesc.forEach((l, i) => txt(l, xs[1] + 3, ty - i * 7.4, 6, nombreFont));
    let ey = ty - lineasDesc.length * 7.4 + 1.4;
    for (const e of extras) { txt(e, xs[1] + 3, ey, 5.25, e === "BONIFICACIÓN" ? neg : reg, GRIS); ey -= 6.6; }
    centro(f2(d.cantidad), 6, reg, ty, NEGRO, xs[2], cols[2]);
    der(f2(d.precio, dec), xs[3] + cols[3] - 3, ty, 6, reg);
    der(d.descuento > 0 ? "-" + f2(d.descuento, dec) : f2(0, dec), xs[4] + cols[4] - 3, ty, 6, reg);
    der(f2(d.subtotal, dec), xs[5] + cols[5] - 3, ty, 6, reg);
    y -= h; page.drawLine({ start: { x: ML, y }, end: { x: ML + CW, y }, thickness: 0.6, color: rgb(0.13, 0.13, 0.13), dashArray: [1, 1] });
  }
  void primeraPagina;

  // ── Totales + Son ──
  const desc = detalles.reduce((s, d) => s + d.descuento, 0) + num(f.descuentoValor);
  const filas: [string, string, number][] = [["DESCUENTO", "Bs. " + f2(Math.max(0, desc), dec), 6], ["TOTAL:", "Bs. " + f2(total, dec), 6.75]];
  if (valida) filas.push(["IMPORTE BASE CRÉDITO FISCAL:", "Bs. " + f2(total, dec), 6]);
  const bw = Math.max(165 * PX, ...filas.map(([a, b, s]) => neg.widthOfTextAtSize(w(a), s) + neg.widthOfTextAtSize(w(b), s) + 9 * PX * 2 + 9));
  const totH = filas.length * (13.5 + 2.25) + 8 + 12;
  if (y - 8 - totH < MB + footH) { page = pdf.addPage([PW, PH]); y = PH - MT; }
  y -= 8 * PX + 2;
  for (const [a, b, s] of filas) {
    const h = s === 6.75 ? 15 : 13.5; page.drawRectangle({ x: PW - MR - bw, y: y - h, width: bw, height: h, color: AZUL });
    txt(a, PW - MR - bw + 6, y - h / 2 - s * 0.35, s, neg, BLANCO); der(b, PW - MR - 6, y - h / 2 - s * 0.35, s, neg, BLANCO); y -= h + 2.25;
  }
  y -= 4; txt("Son:", ML, y - 6, 6, neg, AZUL); txt(" " + doc.letras, ML + neg.widthOfTextAtSize("Son:", 6), y - 6, 6, ita, GRIS);

  // ── Pie anclado abajo ──
  const yb = MB;
  page.drawLine({ start: { x: ML, y: yb + 11 }, end: { x: PW - MR, y: yb + 11 }, thickness: 0.6, color: rgb(0.87, 0.89, 0.9) });
  const pie = (emp.footer || (esNotaVenta ? "" : "Este documento es válido como factura fiscal original.")).replace(/\s+/g, " ");
  txt(pie, ML, yb + 3, 4.5, reg, rgb(0.47, 0.47, 0.47)); der("Impreso: " + fmt(new Date()), PW - MR, yb + 3, 4.5, reg, rgb(0.47, 0.47, 0.47));
  const rb = yb + pieH + 6; // base de la fila firmas + QR
  const sigAncho = CW - (qrUrl ? QR + 9 : 0), sigBox = (sigAncho - 22.5) / 2;
  (esNotaVenta ? [] : [["Elaborado Por", "Firma y Sello"], ["Recibido Por", "Firma del Cliente"]]).forEach(([a, b], i) => {
    const x0 = ML + i * (sigBox + 22.5);
    centro(b, 5.25, reg, rb + 1, GRIS, x0, sigBox); centro(a, 5.25, neg, rb + 7, AZUL, x0, sigBox);
    page.drawLine({ start: { x: x0, y: rb + 12.5 }, end: { x: x0 + sigBox, y: rb + 12.5 }, thickness: 0.75, color: rgb(0.6, 0.6, 0.6) });
  });
  if (qrUrl) {
    const png = await QRCode.toBuffer(qrUrl, { margin: 0, width: 300 }), img = await pdf.embedPng(png);
    page.drawImage(img, { x: PW - MR - QR, y: rb + 9, width: QR, height: QR });
    centro("Escanea para verificar", 4.5, reg, rb + 1.5, rgb(0.47, 0.47, 0.47), PW - MR - QR, QR);
  }
  let yg = rb + rowH + 8 + legal.length * 7.4;
  for (const { l, size, font } of legal) { centro(l, size, font, yg - 5.5, NEGRO); yg -= 7.4; }
  return pdf.save();
}

export async function generarCartaPdf(idFactura: number): Promise<Uint8Array> {
  const doc = await cargarDocumento(idFactura);
  if (!doc) throw new Error(`Factura ${idFactura} no encontrada`);
  return generarCartaPdfDeDocumento(doc);
}
