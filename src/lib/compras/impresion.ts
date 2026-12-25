import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { datosEmpresaImpresion } from "@/lib/siat/empresa-impresion";
import { informeCartaHtml, datosHtml, tablaHtml, totalesHtml, notaHtml, fechaBo, f2, type EmpresaCarta } from "@/lib/impresion/informe-carta";
import { compras, detalleCompras, detallePedidos, pedidos, proveedores, configuraciones } from "@/db/schema";

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
const m2 = (n: unknown) => (Number(n) || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fecha = (d: Date | string | null | undefined, hora = false) => {
  const p = (n: number) => String(n).padStart(2, "0");
  // Fechas sin hora ("2026-12-21"): se formatean tal cual, sin pasar por la zona horaria.
  const solo = typeof d === "string" ? d.match(/^(\d{4})-(\d{2})-(\d{2})$/) : null;
  if (solo) return `${solo[3]}/${solo[2]}/${solo[1]}` + (hora ? " 00:00" : "");
  const x = d ? new Date(d) : new Date();
  // Marcas de tiempo: hora de Bolivia (UTC-4).
  const b = new Date(x.getTime() - 4 * 3600_000);
  return `${p(b.getUTCDate())}/${p(b.getUTCMonth() + 1)}/${b.getUTCFullYear()}` + (hora ? ` ${p(b.getUTCHours())}:${p(b.getUTCMinutes())}` : "");
};

async function empresa() {
  const rows = await db.select().from(configuraciones);
  const g = (k: string, d: string) => rows.find((r) => r.clave === k)?.valor || d;
  return { nombre: g("empresa_nombre", "CHAVIX FARMACIAS"), nit: g("empresa_nit", "NIT"), tel: g("empresa_telefono", "Tel."), dir: g("empresa_direccion", "Dirección"), ciudad: g("empresa_ciudad", "") };
}

export async function datosPedido(id: number) {
  const [p] = await db.select().from(pedidos).where(eq(pedidos.id, id));
  if (!p) return null;
  const [prov] = p.idProveedor ? await db.select().from(proveedores).where(eq(proveedores.id, p.idProveedor)) : [];
  const det = await db.select({ d: detallePedidos, nombre: sql<string>`(SELECT COALESCE(p."Nombre_comercial", p."Nombre_generico") FROM productos p WHERE p.id = ${detallePedidos.idProducto})` })
    .from(detallePedidos).where(eq(detallePedidos.pedidoId, id)).orderBy(detallePedidos.id);
  const detalles = det.map((x) => ({ nombre: x.d.nombreProducto || x.nombre || "Producto sin nombre", cantidad: x.d.cantidad, pu: Number(x.d.precioUnitario) }));
  return { p, prov: { nombre: prov?.nombreFiscal ?? p.proveedor ?? "N/A", nit: prov?.numeroDocumento ?? "N/A", dir: prov?.direccion ?? "N/A", tel: prov?.telefono ?? "N/A" }, detalles, descuento: Number(p.descuento) || 0, subtotal: detalles.reduce((s, d) => s + d.cantidad * d.pu, 0), e: await empresa(), emp: (await datosEmpresaImpresion()) as EmpresaCarta };
}
type DP = NonNullable<Awaited<ReturnType<typeof datosPedido>>>;

const BOTONES = (fn = "window.print()") => `<div class="print-buttons no-print" style="display:flex;gap:10px;justify-content:center;margin-bottom:20px"><button class="btn btn-print" onclick="${fn}">🖨 Imprimir</button><button class="btn btn-close" onclick="window.close()">✕ Cerrar</button></div>`;
const AUTO = `<script>document.addEventListener('DOMContentLoaded',function(){if(new URLSearchParams(location.search).get('autoPrint')==='1')setTimeout(function(){window.print()},500)})</script>`;
const doc = (t: string, css: string, body: string) => `<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>${esc(t)}</title><style>${css}</style></head><body>${body}${AUTO}</body></html>`;

const CSS_BTN = `.btn{padding:10px 20px;border:none;border-radius:4px;cursor:pointer;font-size:14px;font-weight:600}.btn-print{background:#3498db;color:#fff}.btn-close{background:#95a5a6;color:#fff}.btn:hover{opacity:.8}`;
const CSS_RESP = `@media screen and (max-width:1023.98px){body{padding:10px!important}.print-container{max-width:100%!important;min-height:0!important;padding:14px!important;overflow-x:auto}.header,.footer,.parties,.hd,.p{flex-wrap:wrap;gap:12px}.company-info{margin-left:0!important}.document-header{flex:1 1 100%!important;text-align:left!important}.t{text-align:left!important}table{min-width:460px}.p>div{flex:1 1 220px}.sig{flex-wrap:wrap;gap:24px}.btn{min-height:40px}.print-buttons{flex-wrap:wrap}.c{width:100%!important;max-width:480px;margin:10px}}`;
const CSS_LETTER = `*{margin:0;padding:0;box-sizing:border-box}body{font-family:'Segoe UI',Tahoma,Geneva,Verdana,sans-serif;background:#f5f5f5;padding:20px}@page{margin:0}@media print{body{background:#fff;padding:0}.no-print{display:none!important}}
.print-container{max-width:210mm;min-height:297mm;background:#fff;margin:0 auto;padding:20mm;box-shadow:0 0 10px rgba(0,0,0,.1)}.header{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:3px solid #2c3e50;padding-bottom:15px;margin-bottom:20px}
.company-info{flex:1;margin-left:20px}.company-info h1{font-size:24px;color:#2c3e50;margin-bottom:5px}.company-info p{font-size:11px;color:#555;margin:2px 0;line-height:1.4}.document-header{flex:0 0 150px;text-align:right}.document-type{font-size:18px;font-weight:bold;color:#e74c3c;margin-bottom:5px}.document-number{font-size:13px;color:#666;margin-bottom:10px}.document-date{font-size:11px;color:#888}
.parties{display:flex;gap:20px;margin-bottom:20px;font-size:11px}.party{flex:1}.party-label{font-weight:bold;color:#2c3e50;margin-bottom:5px}.party-detail{color:#555;line-height:1.6;margin-bottom:2px}
table{width:100%;border-collapse:collapse;margin-bottom:20px;font-size:11px}th{background:#34495e;color:#fff;padding:8px;text-align:left;border:1px solid #2c3e50}td{padding:8px;border:1px solid #ecf0f1;color:#333}tr:nth-child(even){background:#f9f9f9}.text-center{text-align:center}.text-right{text-align:right}
.totals{display:flex;justify-content:flex-end;gap:30px;margin-bottom:20px;font-size:12px}.total-item{min-width:120px}.total-label{color:#666;margin-bottom:3px}.total-value{font-weight:bold;color:#2c3e50;font-size:14px}
.footer{border-top:2px solid #2c3e50;padding-top:10px;margin-top:30px;font-size:10px;text-align:center;color:#888;display:flex;justify-content:space-between;align-items:center}${CSS_BTN}${CSS_RESP}`;

export function pedidoCarta(x: DP) {
  const total = x.subtotal - x.descuento;
  const filas = x.detalles.map((d, i) => [i + 1, { html: `<strong>${esc(d.nombre)}</strong>` }, f2(d.cantidad), f2(d.pu), f2(d.cantidad * d.pu)] as const);
  return informeCartaHtml({
    emp: x.emp, titulo: "PEDIDO DE COMPRA", tituloVentana: `Pedido #${x.p.id} - Hoja Carta`,
    identificacion: [["PEDIDO N°:", String(x.p.id)], ["FECHA:", fecha(x.p.fecha)]],
    cuerpo: [
      datosHtml({ izq: [["PROVEEDOR:", x.prov.nombre], ["NIT:", x.prov.nit], ["DIRECCIÓN:", x.prov.dir], ["TELÉFONO:", x.prov.tel]], der: [["EMPRESA COMPRADORA:", x.e.nombre], ["NIT:", x.e.nit], ["DIRECCIÓN:", x.e.dir], ["TELÉFONO:", x.e.tel]] }),
      tablaHtml({ columnas: [{ titulo: "Ítem", ancho: 8, align: "c" }, { titulo: "Producto", ancho: 42 }, { titulo: "Cantidad", ancho: 14, align: "c" }, { titulo: "Precio Unit. (Bs)", ancho: 18, align: "r" }, { titulo: "Subtotal (Bs)", ancho: 18, align: "r" }], filas: filas.map((f) => [...f]), vacio: "No hay detalles disponibles" }),
      totalesHtml([["SUBTOTAL:", "Bs. " + f2(x.subtotal)], ["DESCUENTO:", "Bs. " + f2(x.descuento)], ["TOTAL PEDIDO:", "Bs. " + f2(total), { grande: true }]]),
    ],
  });
}

export function pedidoTermico(x: DP) {
  const css = `*{margin:0;padding:0;box-sizing:border-box}body{font-family:'Courier New',monospace;background:#f5f5f5;padding:10px}@page{margin:0}@media print{body{background:#fff;padding:0}.no-print{display:none!important}}.print-container{width:80mm;background:#fff;margin:0 auto;padding:5mm;font-size:12px;line-height:1.4}
.header{text-align:center;border-bottom:2px dashed #000;padding-bottom:8px;margin-bottom:10px}.company-name{font-size:14px;font-weight:bold}.company-info{font-size:10px;color:#333;line-height:1.3}.document-title{font-size:13px;font-weight:bold}.document-number,.document-date{font-size:10px}
.section{margin-bottom:8px;border-bottom:1px dashed #000;padding-bottom:6px}.section-title{font-weight:bold;font-size:11px;text-transform:uppercase}.info-line{font-size:10px}.items-header,.item-row{display:grid;grid-template-columns:30px 1fr 70px;gap:4px;font-size:10px}.items-header{font-weight:bold;border-bottom:1px solid #000}.item-total{text-align:right}
.totals{border-top:2px dashed #000;margin-top:8px;padding-top:6px}.total-row{display:flex;justify-content:space-between;font-size:11px}.total-row.final{font-weight:bold;font-size:13px}.separator{text-align:center;margin:8px 0}.footer{text-align:center;font-size:9px}${CSS_BTN}${CSS_RESP}`;
  const e = x.e;
  const items = x.detalles.length ? x.detalles.map((d) => `<div class="item-row"><div>${Math.round(d.cantidad)}</div><div>${esc(d.nombre.slice(0, 20))}</div><div class="item-total">Bs. ${m2(d.cantidad * d.pu)}</div></div><div style="font-size:8px;color:#888;padding-left:34px">@ Bs. ${m2(d.pu)}</div>`).join("") : `<div style="text-align:center;color:#999;font-size:9px">Sin detalles</div>`;
  return doc(`Pedido #${x.p.id} - Papel Térmico`, css, `${BOTONES()}<div class="print-container"><div class="header"><div class="company-name">${esc(e.nombre)}</div><div class="company-info">NIT: ${esc(e.nit)}<br>Tel: ${esc(e.tel)}<br>${esc(e.dir)}</div></div>
<div style="text-align:center;margin-bottom:10px"><div class="document-title">PEDIDO DE COMPRA</div><div class="document-number">No. ${x.p.id}</div><div class="document-date">${fecha(x.p.fecha, true)}</div></div>
<div class="section"><div class="section-title">Proveedor</div><div class="info-line"><b>${esc(x.prov.nombre)}</b><br>NIT: ${esc(x.prov.nit)}</div></div>
<div class="items"><div class="items-header"><div>Cant</div><div>Producto</div><div>Subtotal</div></div>${items}</div>
<div class="totals"><div class="total-row"><span>Subtotal:</span><span>Bs. ${m2(x.subtotal)}</span></div><div class="total-row"><span>Descuento:</span><span>Bs. ${m2(x.descuento)}</span></div><div class="total-row final"><span>TOTAL:</span><span>Bs. ${m2(x.subtotal - x.descuento)}</span></div></div>
<div class="separator">_ _ _ _ _ _ _ _ _ _ _</div><div class="footer"><div>Formato: Papel Térmico (80mm)</div><div>Generado por CHAVIX</div><div>${fecha(null, true)}</div></div>
<div style="margin-top:15px;text-align:center;font-size:9px"><div style="margin-bottom:30px"></div><div style="border-top:1px solid #000;padding-top:3px;display:inline-block;width:70mm">Firma / Sello</div></div></div>`);
}

export function pedidoSelector(x: DP, base: string) {
  const css = `*{margin:0;padding:0;box-sizing:border-box}body{font-family:'Segoe UI',sans-serif;background:rgba(0,0,0,.5);min-height:100vh;display:flex;align-items:center;justify-content:center}.c{background:#fff;border-radius:12px;width:480px;overflow:hidden}.h{background:linear-gradient(135deg,#17a2b8,#138496);color:#fff;padding:20px;position:relative}.h h1{font-size:18px}.b{padding:20px}.pi{background:#f0f4f8;border-radius:8px;padding:10px;font-size:13px;margin-bottom:14px}.card{display:flex;gap:14px;border:2px solid #dee2e6;border-radius:10px;padding:14px;margin-bottom:10px;cursor:pointer}.card:hover{border-color:#17a2b8;background:#f0fbfd}.n{font-weight:700}.d{font-size:12px;color:#666}.f{padding:12px 20px;border-top:1px solid #eee;text-align:right}button{padding:8px 16px;border:0;border-radius:6px;background:#6c757d;color:#fff;cursor:pointer}${CSS_RESP}`;
  return doc(`Pedido #${x.p.id} - Formato`, css, `<div class="c"><div class="h"><h1>Seleccionar Formato de Impresión</h1><p>Elige cómo deseas imprimir tu pedido</p></div><div class="b"><div class="pi"><strong>📌 Pedido #${x.p.id}</strong><br>Proveedor: ${esc(x.prov.nombre)}<br>Fecha: ${fecha(x.p.fecha)}</div>
<div class="card" onclick="location.href='${base}?formato=letter'"><div style="font-size:28px">📄</div><div><div class="n">Hoja Carta</div><div class="d">Formato estándar para impresoras convencionales</div><div class="d">Tamaño: 8.5" × 11" (210mm × 297mm)</div></div></div>
<div class="card" onclick="location.href='${base}?formato=thermal'"><div style="font-size:28px">🧾</div><div><div class="n">Papel Térmico</div><div class="d">Formato compacto para impresoras térmicas</div><div class="d">Tamaño: 80mm (ancho estándar de rollo térmico)</div></div></div></div>
<div class="f"><button onclick="window.close()">✕ Cancelar</button></div></div>`);
}

/** Port de ComprasController::imprimir (complements.print-document: ORDEN DE COMPRA). */
export async function compraImpresion(id: number, usuario: string) {
  const [c] = await db.select().from(compras).where(eq(compras.id, id));
  if (!c) return null;
  const [prov] = c.idProveedor ? await db.select().from(proveedores).where(eq(proveedores.id, c.idProveedor)) : [];
  const det = await db.select({ d: detalleCompras, codigo: sql<string>`(SELECT p.codigo FROM productos p WHERE p.id = ${detalleCompras.idProducto})`, nombre: sql<string>`(SELECT p."Nombre_comercial" FROM productos p WHERE p.id = ${detalleCompras.idProducto})` })
    .from(detalleCompras).where(and(eq(detalleCompras.idCompra, id), eq(detalleCompras.activo, true))).orderBy(detalleCompras.id);
  const e = await empresa();
  const sub = Number(c.importeTotal), desc = Number(c.descuento), total = Number(c.totalPagar ?? sub - desc);
  const emp = (await datosEmpresaImpresion()) as EmpresaCarta;
  const filas = det.map((x) => [esc(x.codigo ?? "-"), esc(x.nombre ?? "—"), String(x.d.cantidad), m2(x.d.precioUnitario), m2(x.d.precioTotal)].map((t, i) => (i < 2 ? { html: t } : t)));
  const prov_ = esc(prov?.nombreFiscal ?? c.razonSocial ?? "");
  return informeCartaHtml({
    emp, titulo: "ORDEN DE COMPRA", tituloVentana: `Compra #${c.id}`,
    identificacion: [["N° FACTURA:", String(c.nroFactura ?? c.id)], ["FECHA:", fecha(c.fechaFactura)]],
    cuerpo: [
      datosHtml({ izq: [["PROVEEDOR:", { html: prov_ }], ["NIT:", prov?.numeroDocumento ?? c.nitProveedor ?? ""], ["DIRECCIÓN:", prov?.direccion ?? ""], ["TELÉFONO:", prov?.telefono ?? ""], ["COMPRADOR:", e.nombre], ["NIT COMPRADOR:", e.nit]],
        der: [["FORMA DE PAGO:", c.formaPago || "Contado"], ["PAGADO:", "Bs. " + m2(c.totalPagado)], ["SALDO:", "Bs. " + m2(c.totalSaldo)], ["TIPO:", "Compra"], ["ESTADO:", String(c.estado ?? "")]] }),
      tablaHtml({ columnas: [{ titulo: "Código", ancho: 16 }, { titulo: "Descripción", ancho: 44 }, { titulo: "Cant.", ancho: 10, align: "r" }, { titulo: "P. Unit (Bs)", ancho: 15, align: "r" }, { titulo: "Total (Bs)", ancho: 15, align: "r" }], filas, vacio: "Sin detalle" }),
      totalesHtml([["SUBTOTAL:", "Bs. " + m2(sub)], ["DESCUENTO:", "Bs. " + m2(desc)], ["TOTAL:", "Bs. " + m2(total), { grande: true }]]),
      ...(c.glosa ? [notaHtml(String(c.glosa), "Observaciones:")] : []),
    ],
    pie: `Comprobante de compra · Sistema CHAVIX - ${usuario}`,
  });
}
