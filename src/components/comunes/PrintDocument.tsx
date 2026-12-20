"use client";
import { useEffect } from "react";
import { PRINT_DOCUMENT_CSS } from "./print-document-css";
import type { DatosEmpresa } from "@/lib/comunes/empresa";

// Port de complements/print-document.blade.php (carta o ticket 80 mm con termico=true).
export type ItemDoc = { code?: string; codigo?: string; description?: string; nombre?: string; descripcion?: string; lote?: string; fecha_vencimiento?: string;
  unit?: string; unidad?: string; quantity?: number; cantidad?: number; unit_price?: number; precio_unitario?: number; tax?: number; total_linea?: number; total?: number };
export type Parte = { nombre?: string; nit?: string; direccion?: string; telefono?: string };
export type PrintDocumentProps = {
  empresa: DatosEmpresa; documentTitle?: string; documentType?: string; documentNumber?: string; documentDate?: string; termico?: boolean; autoprint?: boolean;
  showParties?: boolean; supplierInfo?: Parte; clientInfo?: Parte; additionalInfo?: Record<string, string | number | null | undefined>;
  items?: ItemDoc[]; showItemCode?: boolean; showUnit?: boolean; showQuantity?: boolean; showUnitPrice?: boolean; showTax?: boolean; showLineTotal?: boolean;
  totals?: { subtotal?: number; discount?: number; tax?: number; iva?: number; tax_label?: string; tax_rate?: number | string; total?: number; total_final?: number };
  observations?: string; legalNotice?: string; showSignatures?: boolean; printedBy?: string; offsetMm?: number;
};

const fecha = () => { const d = new Date(), p = (n: number) => String(n).padStart(2, "0"); return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} · ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`; };

export default function PrintDocument(p: PrintDocumentProps) {
  const { empresa: e, termico } = p;
  const nf = (n = 0) => Number(n).toLocaleString("en-US", { minimumFractionDigits: e.decimales, maximumFractionDigits: e.decimales });
  const titulo = p.documentTitle ?? p.documentType ?? "Documento";
  const enMarco = typeof window !== "undefined" && window.self !== window.top;

  useEffect(() => {
    document.body.classList.toggle("thermal", !!termico);
    document.body.style.paddingBottom = "64px";
    if (p.autoprint) { const t = setTimeout(() => window.print(), 600); return () => clearTimeout(t); }
    return () => { document.body.classList.remove("thermal"); document.body.style.paddingBottom = ""; };
  }, [termico, p.autoprint]);

  function volver() {
    if (window.self !== window.top) { try { window.parent.postMessage({ chavix: "cerrar-vista" }, "*"); } catch { /* sin padre */ } return; }
    if (window.opener) { window.close(); return; }
    if (history.length > 1) { history.back(); return; }
    location.href = "/";
  }
  function imprimir() {
    const api = (window as unknown as { electronAPI?: { printSilent?: (h: string, o: object) => Promise<{ ok?: boolean }> } }).electronAPI;
    if (api?.printSilent) {
      api.printSilent("<!DOCTYPE html>" + document.documentElement.outerHTML, { formato: termico ? "thermal" : "letter" }).then((r) => { if (!r?.ok) window.print(); }).catch(() => window.print());
      return;
    }
    window.print();
  }

  const partes = p.showParties && (p.supplierInfo || p.clientInfo);
  const info = Object.entries(p.additionalInfo ?? {}).filter(([, v]) => v !== null && v !== undefined && v !== "" && v !== 0);
  const t = p.totals;
  const iva = t?.tax || t?.iva;
  const fila = (k: string, v?: string) => (v ? <div className="party-row"><b>{k}:</b> {v}</div> : null);
  const parte = (lbl: string, x: Parte, nit: string) => (
    <div className="party"><div className="party-lbl">{lbl}</div><div className="party-row"><b>Nombre:</b> {x.nombre ?? "-"}</div>
      {fila(nit, x.nit)}{fila("Dir", x.direccion)}{fila("Tel", x.telefono)}</div>);

  return (
    <>
      <style>{PRINT_DOCUMENT_CSS}</style>
      <style>{`@page{${termico ? "size:80mm auto;margin:0" : "margin:0;size:letter"}}${enMarco ? ".no-print{display:none !important}body{padding-bottom:0 !important;background:#fff}.sheet{margin:0 auto;box-shadow:none}" : ""}`}</style>
      {termico && !!p.offsetMm && <style>{`@media print{body{position:relative !important;left:${p.offsetMm}mm !important}}`}</style>}
      <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css" precedence="default" />
      <title>{titulo}</title>

      <div className="no-print win-head"><span><i className="fa-solid fa-file-lines" aria-hidden="true" /> {titulo}</span>
        <button type="button" className="win-x" aria-label="Cerrar" onClick={volver}>&times;</button></div>
      <div className="no-print win-foot">
        <button type="button" className="btn-print" onClick={imprimir}><i className="fa-solid fa-print" aria-hidden="true" /> Imprimir</button>
        <button type="button" className="btn-back" onClick={volver}><i className="fa-solid fa-xmark" aria-hidden="true" /> Cerrar</button></div>

      <div className="sheet">
        <div className="doc-header">
          {e.logo && <div className="header-logo"><img src={"/" + e.logo} alt="Logo" /></div>}
          <div className="header-info">
            <div className="biz-data"><div className="biz-name">{e.nombre}</div><div className="biz-sub">{e.sucursal}</div>
              {e.nit && <div className="biz-sub"><b>NIT:</b> {e.nit}</div>}{e.direccion && <div className="biz-sub">{e.direccion}</div>}
              {e.ciudad && <div className="biz-sub">{e.ciudad}</div>}{e.telefono && <div className="biz-sub">Telf: {e.telefono}</div>}</div>
            <div className="doc-title-block"><div className="doc-type">{p.documentType ?? "DOCUMENTO"}</div>
              {p.documentNumber && <div className="doc-number">{p.documentNumber}</div>}
              <div className="doc-date">Fecha: {p.documentDate ?? new Date().toLocaleDateString("es-BO", { day: "2-digit", month: "2-digit", year: "numeric" })}</div></div>
          </div>
        </div>

        <div className="body-section">
          {partes && <div className="parties">{p.supplierInfo && parte("Proveedor", p.supplierInfo, "NIT")}{p.clientInfo && parte("Cliente", p.clientInfo, "NIT/CI")}</div>}
          {info.length > 0 && <div className="add-info">{info.map(([k, v]) => <div className="add-info-item" key={k}><b>{k}</b> {String(v)}</div>)}</div>}

          {!!p.items?.length && (
            <table className="items"><thead><tr><th style={{ width: 28 }}>#</th>{p.showItemCode && <th style={{ width: 60 }}>Código</th>}<th>Descripción</th>
              {p.showUnit && <th className="c" style={{ width: 50 }}>Unid.</th>}{p.showQuantity && <th className="c" style={{ width: 48 }}>Cant.</th>}
              {p.showUnitPrice && <th className="r" style={{ width: 72 }}>P. Unit.</th>}{p.showTax && <th className="r" style={{ width: 60 }}>IVA</th>}
              {p.showLineTotal && <th className="r" style={{ width: 72 }}>Total</th>}</tr></thead>
              <tbody>{p.items.map((it, i) => (
                <tr key={i}><td className="c">{i + 1}</td>{p.showItemCode && <td className="c">{it.code ?? it.codigo ?? "-"}</td>}
                  <td><span style={{ fontWeight: e.nombresNegrita ? 700 : 400 }}>{it.description ?? it.nombre ?? it.descripcion ?? "-"}</span>
                    {it.lote && <div className="item-sub">Lote: {it.lote}</div>}{it.fecha_vencimiento && <div className="item-sub">Venc: {it.fecha_vencimiento}</div>}</td>
                  {p.showUnit && <td className="c">{it.unit ?? it.unidad ?? "-"}</td>}{p.showQuantity && <td className="c">{it.quantity ?? it.cantidad ?? 0}</td>}
                  {p.showUnitPrice && <td className="r">{nf(it.unit_price ?? it.precio_unitario)}</td>}{p.showTax && <td className="r">{nf(it.tax)}</td>}
                  {p.showLineTotal && <td className="r" style={{ fontWeight: 600 }}>{nf(it.total_linea ?? it.total)}</td>}</tr>))}</tbody></table>)}

          {t && Object.keys(t).length > 0 && (
            <div className="totals-wrap"><div className="totals-box">
              {t.subtotal !== undefined && (!!t.discount || !!iva) && <div className="tot-row"><span>Subtotal:</span><span>Bs {nf(t.subtotal)}</span></div>}
              {!!t.discount && t.discount > 0 && <div className="tot-row desc-row"><span>Descuento:</span><span>-Bs {nf(t.discount)}</span></div>}
              {!!iva && <div className="tot-row"><span>{t.tax_label ?? "IVA"}{t.tax_rate ? ` (${t.tax_rate}%)` : ""}:</span><span>Bs {nf(t.tax ?? t.iva)}</span></div>}
              <div className="tot-row"><span>TOTAL:</span><span>Bs {nf(t.total ?? t.total_final)}</span></div>
            </div></div>)}

          {p.observations && <div className="obs-box"><b>Observaciones:</b> {p.observations}</div>}
          {p.legalNotice && <div className="legal-notice">{p.legalNotice}</div>}
          {p.showSignatures && <div className="sigs">{[["Autorizado Por", "Firma y Sello"], ["Recibido Por", "Firma"], ["Despachado Por", "Firma"]].map(([a, b]) =>
            <div className="sig" key={a}><div className="sig-line" /><div className="sig-lbl">{a}</div><div>{b}</div></div>)}</div>}
        </div>

        <div className="doc-footer"><span>Impreso: {fecha()}{p.printedBy ? ` · ${p.printedBy}` : ""}</span><div className="footer-stamp">CHAVIX</div></div>
      </div>
    </>
  );
}
