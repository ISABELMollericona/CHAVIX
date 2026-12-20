import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { compras, detalleCompras, detallePedidos, pedidos, proveedores, configuraciones } from "@/db/schema";

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
const m2 = (n: unknown) => (Number(n) || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fecha = (d: Date | string | null | undefined, hora = false) => {
  const x = d ? new Date(d) : new Date(); const p = (n: number) => String(n).padStart(2, "0");
  return `${p(x.getDate())}/${p(x.getMonth() + 1)}/${x.getFullYear()}` + (hora ? ` ${p(x.getHours())}:${p(x.getMinutes())}` : "");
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
  return { p, prov: { nombre: prov?.nombreFiscal ?? p.proveedor ?? "N/A", nit: prov?.numeroDocumento ?? "N/A", dir: prov?.direccion ?? "N/A", tel: prov?.telefono ?? "N/A" }, detalles, subtotal: detalles.reduce((s, d) => s + d.cantidad * d.pu, 0), e: await empresa() };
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
  const filas = x.detalles.length ? x.detalles.map((d, i) => `<tr><td class="text-center">${i + 1}</td><td><strong>${esc(d.nombre)}</strong></td><td class="text-center">${m2(d.cantidad)}</td><td class="text-right">Bs. ${m2(d.pu)}</td><td class="text-right"><strong>Bs. ${m2(d.cantidad * d.pu)}</strong></td></tr>`).join("") : `<tr><td colspan="5" class="text-center" style="color:#999">No hay detalles disponibles</td></tr>`;
  const e = x.e;
  return doc(`Pedido #${x.p.id} - Hoja Carta`, CSS_LETTER, `${BOTONES()}<div class="print-container"><div class="header"><div style="width:80px;height:80px;background:#ecf0f1;border-radius:4px"></div><div class="company-info"><h1>${esc(e.nombre)}</h1><p><strong>NIT:</strong> ${esc(e.nit)}</p><p><strong>Teléfono:</strong> ${esc(e.tel)}</p><p><strong>Dirección:</strong> ${esc(e.dir)}</p></div><div class="document-header"><div class="document-type">PEDIDO DE COMPRA</div><div class="document-number">#${x.p.id}</div><div class="document-date">${fecha(x.p.fecha)}</div></div></div>
<div class="parties"><div class="party"><div class="party-label">PROVEEDOR:</div><div class="party-detail"><strong>${esc(x.prov.nombre)}</strong></div><div class="party-detail">NIT: ${esc(x.prov.nit)}</div><div class="party-detail">Dirección: ${esc(x.prov.dir)}</div><div class="party-detail">Teléfono: ${esc(x.prov.tel)}</div></div>
<div class="party"><div class="party-label">EMPRESA COMPRADORA:</div><div class="party-detail"><strong>${esc(e.nombre)}</strong></div><div class="party-detail">NIT: ${esc(e.nit)}</div><div class="party-detail">Dirección: ${esc(e.dir)}</div><div class="party-detail">Teléfono: ${esc(e.tel)}</div></div></div>
<table><thead><tr><th style="width:8%">Ítem</th><th style="width:40%">Producto</th><th style="width:12%;text-align:center">Cantidad</th><th style="width:12%;text-align:right">Precio Unit.</th><th style="width:18%;text-align:right">Subtotal</th></tr></thead><tbody>${filas}</tbody></table>
<div class="totals"><div class="total-item"><div class="total-label">Subtotal:</div><div class="total-value">Bs. ${m2(x.subtotal)}</div></div><div class="total-item"><div class="total-label">TOTAL PEDIDO:</div><div class="total-value" style="color:#e74c3c;font-size:16px">Bs. ${m2(x.subtotal)}</div></div></div>
<div class="footer"><div>Formato: Hoja Carta</div><div style="flex:1"><p>Generado por CHAVIX SISTEMA DE FACTURACIÓN</p><p>${fecha(null, true)}</p></div><div>Página 1 de 1</div></div></div>`);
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
<div class="totals"><div class="total-row"><span>Subtotal:</span><span>Bs. ${m2(x.subtotal)}</span></div><div class="total-row final"><span>TOTAL:</span><span>Bs. ${m2(x.subtotal)}</span></div></div>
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
    .from(detalleCompras).where(eq(detalleCompras.idCompra, id)).orderBy(detalleCompras.id);
  const e = await empresa();
  const sub = Number(c.importeTotal), desc = Number(c.descuento), total = Number(c.totalPagar ?? sub - desc);
  const css = `*{box-sizing:border-box}body{font-family:'Segoe UI',Arial,sans-serif;padding:20px;color:#222}@media print{.no-print{display:none!important}}.hd{display:flex;justify-content:space-between;border-bottom:3px solid #2c3e50;padding-bottom:12px;margin-bottom:14px}h1{font-size:22px;color:#2c3e50}.t{font-size:18px;font-weight:bold;color:#e74c3c;text-align:right}table{width:100%;border-collapse:collapse;font-size:12px;margin:14px 0}th{background:#34495e;color:#fff;padding:7px;text-align:left}td{padding:7px;border:1px solid #ecf0f1}.r{text-align:right}.p{display:flex;gap:30px;font-size:12px}.p>div{flex:1}.sig{display:flex;justify-content:space-around;margin-top:60px;font-size:12px}.sig div{border-top:1px solid #000;padding-top:4px;width:200px;text-align:center}${CSS_BTN}${CSS_RESP}`;
  const filas = det.map((x) => `<tr><td>${esc(x.codigo ?? "-")}</td><td>${esc(x.nombre ?? "—")}</td><td class="r">${x.d.cantidad}</td><td class="r">${m2(x.d.precioUnitario)}</td><td class="r">${m2(x.d.precioTotal)}</td></tr>`).join("");
  return doc(`Compra #${c.id}`, css, `${BOTONES()}<div class="hd"><div><h1>${esc(e.nombre)}</h1><div style="font-size:11px">NIT: ${esc(e.nit)} · ${esc(e.dir)} ${esc(e.ciudad)} · Tel: ${esc(e.tel)}</div></div><div><div class="t">ORDEN DE COMPRA</div><div style="text-align:right;font-size:13px">${esc(c.nroFactura ?? c.id)}<br>${fecha(c.fechaFactura)}</div></div></div>
<div class="p"><div><b>PROVEEDOR</b><br>${esc(prov?.nombreFiscal ?? c.razonSocial ?? "")}<br>NIT: ${esc(prov?.numeroDocumento ?? c.nitProveedor ?? "")}<br>${esc(prov?.direccion ?? "")}<br>${esc(prov?.telefono ?? "")}</div><div><b>COMPRADOR</b><br>${esc(e.nombre)}<br>NIT: ${esc(e.nit)}<br>${esc(e.dir)}</div><div>Forma de Pago: ${esc(c.formaPago || "Contado")}<br>Pagado: ${m2(c.totalPagado)}<br>Saldo: ${m2(c.totalSaldo)}<br>Tipo: Compra<br>Estado: ${esc(c.estado)}</div></div>
<table><thead><tr><th>Código</th><th>Descripción</th><th class="r">Cant.</th><th class="r">P. Unit</th><th class="r">Total</th></tr></thead><tbody>${filas}</tbody></table>
<div style="text-align:right;font-size:13px">Subtotal: ${m2(sub)}<br>Descuento: ${m2(desc)}<br><b style="font-size:16px">Total: ${m2(total)}</b></div>${c.glosa ? `<p style="font-size:12px"><b>Observaciones:</b> ${esc(c.glosa)}</p>` : ""}
<div class="sig"><div>Entregué conforme</div><div>Recibí conforme</div></div><p style="text-align:center;font-size:10px;color:#888;margin-top:20px">Este documento es válido como comprobante de compra.<br>Sistema CHAVIX - ${esc(usuario)}</p>`);
}
