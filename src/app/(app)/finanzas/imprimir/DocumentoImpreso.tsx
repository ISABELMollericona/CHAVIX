import "./documento.css";
import { inArray } from "drizzle-orm";
import { db } from "@/db";
import { configuraciones } from "@/db/schema";
import { BarraInferior, BarraSuperior } from "./Barra";

export type Doc = {
  documentType: string; documentTitle?: string; documentNumber?: string; documentDate: string;
  showParties?: boolean; clientInfo?: { nombre: string; nit?: string }; supplierInfo?: { nombre: string };
  additionalInfo?: Record<string, string | undefined>; items: { description: string }[];
  totals: { total: number }; observations?: string; showSignatures?: boolean; printedBy?: string; termico?: boolean;
};
const f2 = (n: number) => (Number(n) || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const fechaDMY = (d?: string | Date | null) => { const x = d ? new Date(d) : new Date(); return `${String(x.getDate()).padStart(2, "0")}/${String(x.getMonth() + 1).padStart(2, "0")}/${x.getFullYear()}`; };
export const pad = (p: string, id: number) => p + String(id).padStart(6, "0");

/** Equivalente a complements/print-document.blade.php (carta o térmico). El original no activa columnas de cantidad/precio: sólo # y Descripción. */
export default async function DocumentoImpreso(d: Doc) {
  const filas = await db.select().from(configuraciones).where(inArray(configuraciones.clave, ["empresa_nombre", "empresa_nit", "empresa_direccion", "empresa_ciudad", "empresa_telefono", "empresa_sucursal"]));
  const c = Object.fromEntries(filas.map((r) => [r.clave, r.valor ?? ""]));
  const suc = (c.empresa_sucursal ?? "0") === "0" || !c.empresa_sucursal ? "Casa Matriz" : "Sucursal " + c.empresa_sucursal;
  const ahora = new Date();
  const info = Object.entries(d.additionalInfo ?? {}).filter(([, v]) => v);
  return (
    <div className={"pd" + (d.termico ? " thermal" : "")}>
      <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css" />
      <BarraSuperior titulo={d.documentTitle ?? d.documentType} />
      <BarraInferior />
      <div className="sheet">
        <div className="doc-header"><div className="header-info">
          <div className="biz-data">
            <div className="biz-name">{c.empresa_nombre || "CHAVIX"}</div><div className="biz-sub">{suc}</div>
            {c.empresa_nit && <div className="biz-sub"><b>NIT:</b> {c.empresa_nit}</div>}{c.empresa_direccion && <div className="biz-sub">{c.empresa_direccion}</div>}
            {c.empresa_ciudad && <div className="biz-sub">{c.empresa_ciudad}</div>}{c.empresa_telefono && <div className="biz-sub">Telf: {c.empresa_telefono}</div>}
          </div>
          <div className="doc-title-block"><div className="doc-type">{d.documentType}</div>{d.documentNumber && <div className="doc-number">{d.documentNumber}</div>}<div className="doc-date">Fecha: {d.documentDate}</div></div>
        </div></div>
        <div className="body-section">
          {d.showParties && <div className="parties">
            {d.supplierInfo && <div className="party"><div className="party-lbl">Proveedor</div><div className="party-row"><b>Nombre:</b> {d.supplierInfo.nombre || "-"}</div></div>}
            {d.clientInfo && <div className="party"><div className="party-lbl">Cliente</div><div className="party-row"><b>Nombre:</b> {d.clientInfo.nombre || "-"}</div>{d.clientInfo.nit && <div className="party-row"><b>NIT/CI:</b> {d.clientInfo.nit}</div>}</div>}
          </div>}
          {info.length > 0 && <div className="add-info">{info.map(([k, v]) => <div key={k} className="add-info-item"><b>{k}</b> {v}</div>)}</div>}
          {d.items.length > 0 && <table className="items"><thead><tr><th style={{ width: 28 }}>#</th><th>Descripción</th></tr></thead>
            <tbody>{d.items.map((it, i) => <tr key={i}><td className="c">{i + 1}</td><td>{it.description}</td></tr>)}</tbody></table>}
          <div className="totals-wrap"><div className="totals-box"><div className="tot-row"><span>TOTAL:</span><span>Bs {f2(d.totals.total)}</span></div></div></div>
          {d.observations && <div className="obs-box"><b>Observaciones:</b> <span style={{ whiteSpace: "pre-line" }}>{d.observations}</span></div>}
          {d.showSignatures && <div className="sigs">{[["Autorizado Por", "Firma y Sello"], ["Recibido Por", "Firma"], ["Despachado Por", "Firma"]].map(([a, b]) =>
            <div className="sig" key={a}><div className="sig-line" /><div className="sig-lbl">{a}</div><div>{b}</div></div>)}</div>}
        </div>
        <div className="doc-footer"><span>Impreso: {fechaDMY(ahora)} · {ahora.toTimeString().slice(0, 8)}{d.printedBy ? " · " + d.printedBy : ""}</span><div className="footer-stamp">CHAVIX</div></div>
      </div>
    </div>
  );
}
