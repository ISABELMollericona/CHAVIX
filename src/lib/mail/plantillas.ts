/**
 * Port de app/Mail/* y resources/views/emails/*. Las plantillas reciben datos planos
 * (el llamador los carga de la BD) y devuelven { asunto, html }.
 */

export type DatosDocumento = {
  empresaNombre: string;
  empresaNit?: string;
  clienteNombre?: string | null;
  numero: string; // numero_factura o "ID-n"
  fecha: string; // ya formateada dd/mm/yyyy HH:mm
  total: number;
  cuf?: string | null;
  estadoSiat?: string | null;
  detalles?: { nombre: string; cantidad: number; precioUnitario: number; descuento?: number }[];
};

export type EventoDocumento = "emision" | "emision_offline" | "anulacion" | "reversion";

const esc = (v: unknown) =>
  String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const n2 = (x: number) => Number(x || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const TD = 'style="border:1px solid #dddddd;"';
const fila = (k: string, v: string, mono = false) =>
  `<tr><td ${TD}>${esc(k)}</td><td${mono ? ' class="cx-m"' : ""} style="border:1px solid #dddddd;${mono ? "font-family:monospace;" : ""}">${v}</td></tr>`;

// Solo pantallas <1024px (móvil/tablet); en escritorio no coincide y el correo se ve igual.
const ESTILO_MOVIL =
  "<style>@media screen and (max-width:1023.98px){.cx-mail{width:100%!important;max-width:100%!important;box-sizing:border-box!important;word-wrap:break-word}.cx-t{width:100%!important;max-width:100%!important}.cx-t td,.cx-t th{word-break:break-word}.cx-t td.cx-m{word-break:break-all}}</style>";

const envoltura = (cuerpo: string) =>
  `${ESTILO_MOVIL}<div class="cx-mail" style="font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#222222;line-height:1.5;">${cuerpo}</div>`;
const titulo = (t: string) => `<p style="margin:0 0 14px;font-size:17px;font-weight:bold;">${esc(t)}</p>`;
const saludo = (d: DatosDocumento) =>
  `<p style="margin:0 0 10px;">Estimado/a <strong>${esc(d.clienteNombre || "Estimado cliente")}</strong>,</p>`;
const pie = (d: DatosDocumento) =>
  `<p style="margin:0;">Gracias por su preferencia.<br><strong>${esc(d.empresaNombre)}</strong> — NIT ${esc(d.empresaNit ?? "")}</p>`;
const tabla = (filas: string) =>
  `<table class="cx-t" cellpadding="6" cellspacing="0" style="border-collapse:collapse;font-size:13px;margin:0 0 14px;">${filas}</table>`;

export const esNotaVenta = (numero: string) => numero.trim().toUpperCase().startsWith("NV-");
export const tipoDocumento = (numero: string) => (esNotaVenta(numero) ? "Nota de Venta" : "Factura");

function tablaDetalles(d: DatosDocumento) {
  if (!d.detalles?.length) return "";
  const th = (t: string, a: string) => `<th align="${a}" ${TD}>${t}</th>`;
  const filas = d.detalles.map((x) => {
    const desc = x.descuento ?? 0;
    const sub = x.cantidad * x.precioUnitario - desc;
    const c = (v: string) => `<td align="right" ${TD}>${v}</td>`;
    return `<tr><td ${TD}>${esc(x.nombre)}</td>${c(String(+x.cantidad.toFixed(2)))}${c(n2(x.precioUnitario))}${c(n2(desc))}${c(n2(sub))}</tr>`;
  });
  return tabla(
    `<tr style="background:#f4f4f4;">${th("Detalle", "left")}${th("Cant.", "right")}${th("P. unit.", "right")}${th("Desc.", "right")}${th("Subtotal", "right")}</tr>${filas.join("")}`,
  );
}

const VALIDOS = ["VALIDADA", "VALIDA", "EMITIDA", "ACEPTADA"];

export function asuntoDocumento(d: DatosDocumento, evento: EventoDocumento): string {
  if (esNotaVenta(d.numero)) return `Nota de Venta ${d.numero} - ${d.empresaNombre}`;
  const etiqueta = { emision: "Emisión", emision_offline: "Emisión offline (pendiente de envío a SIAT)", anulacion: "Anulación", reversion: "Reversión" }[evento];
  return `${tipoDocumento(d.numero)} ${d.numero} — ${etiqueta} - ${d.empresaNombre}`;
}

/** FacturaMail / NotaVentaMail / FacturaAnuladaMail / ReversionAnulacionMail. */
export function plantillaDocumento(d: DatosDocumento, evento: EventoDocumento): { asunto: string; html: string } {
  const asunto = asuntoDocumento(d, evento);
  const nv = esNotaVenta(d.numero);
  const base = (estado: string) =>
    tabla(
      fila(nv ? "Nota de venta N°" : "Factura N°", esc(d.numero)) +
        fila(nv ? "Fecha" : "Fecha de emisión", esc(d.fecha)) +
        fila("Total", `<strong>Bs ${n2(d.total)}</strong>`) +
        (nv ? "" : fila("CUF", esc(d.cuf ?? "N/A"), true) + fila("Estado actual", esc(estado))),
    );

  if (nv) {
    return {
      asunto,
      html: envoltura(
        titulo(`Nota de venta — ${d.empresaNombre}`) + saludo(d) +
          `<p style="margin:0 0 14px;">Le enviamos su nota de venta <strong>${esc(d.numero)}</strong>. Encontrará el documento adjunto en PDF.</p>` +
          base("") + tablaDetalles(d) + pie(d),
      ),
    };
  }
  if (evento === "anulacion") {
    return {
      asunto,
      html: envoltura(
        titulo(`Factura anulada — ${d.empresaNombre}`) + saludo(d) +
          `<p style="margin:0 0 14px;">Le informamos que su factura <strong>${esc(d.numero)}</strong> fue <strong>anulada</strong>.</p>` +
          base("Anulada") +
          `<p style="margin:0 0 14px;">Si considera que esta anulación fue un error, contáctenos a la brevedad: la normativa del SIN solo permite revertirla hasta el día 9 del mes siguiente a la emisión de la factura.</p>` +
          pie(d),
      ),
    };
  }
  if (evento === "reversion") {
    return {
      asunto,
      html: envoltura(
        titulo(`Reversión de anulación — ${d.empresaNombre}`) + saludo(d) +
          `<p style="margin:0 0 14px;">Le informamos que la anulación de su factura <strong>${esc(d.numero)}</strong> fue <strong>revertida</strong>. El documento vuelve a tener plena validez fiscal.</p>` +
          base("Válida") +
          `<p style="margin:0 0 14px;">Puede verificar la autenticidad de esta factura ingresando el CUF en el portal del SIN.</p>` + pie(d),
      ),
    };
  }
  const pendiente = !VALIDOS.includes(String(d.estadoSiat ?? "").toUpperCase());
  return {
    asunto,
    html: envoltura(
      titulo(`Factura emitida — ${d.empresaNombre}`) + saludo(d) +
        `<p style="margin:0 0 14px;">Le enviamos su factura <strong>${esc(d.numero)}</strong>. Encontrará el documento adjunto en PDF y en XML.</p>` +
        base(pendiente ? "Emitida (pendiente de validación en el SIN)" : "Válida") + tablaDetalles(d) +
        (pendiente
          ? `<p style="margin:0 0 14px;">Esta factura fue emitida en modalidad fuera de línea y se enviará al SIN en cuanto se restablezca la comunicación. Le volveremos a escribir cuando quede validada.</p>`
          : `<p style="margin:0 0 14px;">Puede verificar la autenticidad de esta factura ingresando el CUF en el portal del SIN.</p>`) +
        pie(d),
    ),
  };
}

export type DatosNota = {
  empresaNombre: string;
  empresaNit?: string;
  tipo: string; // CREDITO | DEBITO
  numero: string | number;
  clienteNombre?: string | null;
  totalDevolucion: number;
  fecha: string; // dd/mm/yyyy
  facturaNo?: string | null;
  cuf?: string | null;
  tieneXml?: boolean;
};

/** NotaCreditoDebitoMail. */
export function plantillaNotaCreditoDebito(n: DatosNota, evento: "emision" | "anulacion" | "reversion" = "emision") {
  const tipo = n.tipo.toUpperCase() === "DEBITO" ? "Nota de Débito" : "Nota de Crédito";
  const etiqueta = { emision: "Emisión", anulacion: "Anulación", reversion: "Reversión" }[evento];
  const asunto = `${tipo} #${n.numero} — ${etiqueta} - ${n.empresaNombre}`;
  if (evento === "emision") {
    return { asunto, html: envoltura(`${esc(tipo)} #${esc(n.numero)} — ${esc(n.empresaNombre)}. El documento va adjunto (${n.tieneXml ? "PDF y XML" : "PDF"}).`) };
  }
  const d: DatosDocumento = { empresaNombre: n.empresaNombre, empresaNit: n.empresaNit, clienteNombre: n.clienteNombre, numero: String(n.numero), fecha: n.fecha, total: n.totalDevolucion };
  const cuerpo = evento === "anulacion"
    ? `Le informamos que su <strong>${esc(tipo)} #${esc(n.numero)}</strong> fue <strong>anulada</strong> ante el SIN.`
    : `Le informamos que la anulación de su <strong>${esc(tipo)} #${esc(n.numero)}</strong> fue <strong>revertida</strong>. El documento vuelve a tener plena validez fiscal.`;
  return {
    asunto,
    html: envoltura(
      titulo(evento === "anulacion" ? `${tipo} anulada — ${n.empresaNombre}` : `Reversión de anulación — ${n.empresaNombre}`) + saludo(d) +
        `<p style="margin:0 0 14px;">${cuerpo}</p>` +
        tabla(
          fila("Nota N°", esc(n.numero)) + fila("Fecha", esc(n.fecha)) + fila("Factura original", esc(n.facturaNo || "—")) +
            fila("Monto", `<strong>Bs ${n2(n.totalDevolucion)}</strong>`) + fila("CUF", esc(n.cuf || "N/A"), true) +
            fila("Estado actual", evento === "anulacion" ? "Anulada" : "Válida"),
        ) + pie(d),
    ),
  };
}
