/** Cotización en ticket térmico, con el mismo diseño que el ticket de la factura (sin datos fiscales). */
import { numeroEnLetras } from "@/lib/siat/letras";
import { ticketCss } from "@/lib/siat/impresion";

type Cot = NonNullable<Awaited<ReturnType<typeof import("@/lib/ventas/cotizaciones").detalle>>>;
type Emp = Awaited<ReturnType<typeof import("@/lib/siat/empresa-impresion").datosEmpresaImpresion>>;

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

export function htmlCotizacionTicket(c: Cot, emp: Emp, offsetMm = 0) {
  const dec = emp.decimales, n = (v: unknown) => Number(v ?? 0);
  const f2 = (v: number, d = dec) => v.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
  const descuento = n(c.descuento), total = n(c.total), subtotal = n(c.importe) || total + descuento;
  const nro = c.nro_cotizacion ?? String(c.id).padStart(7, "0");
  const fecha = c.created_at ? new Date(c.created_at).toLocaleString("es-BO", { timeZone: "America/La_Paz", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "";
  const items = c.detalles.map((d) => `<div class="it"><div class="h"><strong>${d.codigo ? `${esc(d.codigo)} - ` : ""}${esc(d.nombre_producto || "—")}</strong></div>
<table style="width:100%"><tr><td>${f2(d.cantidad, 2)} <strong>X</strong> ${f2(n(d.precio_unitario))}</td><td style="text-align:right"><strong>${f2(n(d.sub_total) || d.cantidad * n(d.precio_unitario))}</strong></td></tr></table></div>`).join("");
  const dato = (l: string, v: unknown) => (v ? `<tr><td>${l}</td><td>${esc(v)}</td></tr>` : "");
  const fila = (l: string, v: number) => `<tr><td class="l"><strong>${l}</strong></td><td><strong>Bs</strong></td><td style="text-align:right"><strong>${f2(v)}</strong></td></tr>`;
  const ajuste = offsetMm ? `@media print{body{position:relative;left:${offsetMm}mm}}` : "";
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Cotización ${esc(nro)}</title>
<style>${ticketCss(emp.anchoMm)}${ajuste}</style></head><body>
<div class="c"><h2 style="margin:0"><strong>COTIZACIÓN</strong></h2>
<p class="emp">${esc(emp.nombre)}</p>${emp.razonSocial && emp.razonSocial !== emp.nombre ? `<p style="margin:0">${esc(emp.razonSocial)}</p>` : ""}<p style="margin:0"><strong>Sucursal No. ${esc(emp.sucursalNumero)}</strong></p>
${emp.direccion ? `<p style="font-size:10px;margin:2px 0 0"><strong>${esc(emp.direccion)}</strong></p>` : ""}${emp.telefono ? `<p style="font-size:10px;margin:0"><strong>Tel. ${esc(emp.telefono)}</strong></p>` : ""}${emp.ciudad ? `<p style="font-size:10px;margin:0"><strong>${esc(emp.ciudad)} - Bolivia</strong></p>` : ""}</div><hr>
<div class="c"><strong>NIT: ${esc(emp.nit)}</strong><br><strong>COTIZACIÓN N°: ${esc(nro)}</strong></div><hr>
<table class="cli">${dato("NOMBRE/RAZÓN SOCIAL:", c.nombre_cliente || "CONSUMIDOR FINAL")}${dato("NIT/CI:", c.nit_ci)}${dato("FECHA:", fecha)}${dato("OFERTA VÁLIDA:", c.oferta_valida || "5 días")}${dato("FORMA DE PAGO:", c.forma_pago)}${dato("LUGAR DE ENTREGA:", c.lugar_entrega)}${dato("DISPOSICIÓN ENTREGA:", c.disposicion_entrega)}</table><hr>
<div class="c det">DETALLE</div>${items}<hr>
<table class="tot">${fila("SUBTOTAL", subtotal)}${fila("DESCUENTO", descuento)}${fila("TOTAL", total)}</table><hr>
<div class="c" style="font-size:10px"><strong>Son: ${esc(numeroEnLetras(total))}</strong></div><hr>
${c.glosa ? `<div class="c" style="font-size:10px">Observaciones: ${esc(c.glosa)}</div>` : ""}
<div class="c" style="font-size:10px"><strong>Cotización sujeta a disponibilidad de stock. No constituye factura.</strong></div>
${emp.footer ? `<div class="c" style="margin:6px 0 0"><strong>${esc(emp.footer)}</strong></div>` : ""}
<div class="no-print c" id="btn-imprimir"><button onclick="window.print()">Imprimir</button></div><script>if(window.self!==window.top)document.getElementById('btn-imprimir')?.remove();if(new URLSearchParams(location.search).get('autoprint')==='1')setTimeout(()=>window.print(),400)</script>
</body></html>`;
}
