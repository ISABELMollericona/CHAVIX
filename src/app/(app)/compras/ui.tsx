"use client";
import type { InformeTabla } from "@/components/comunes/JTabla";
import React from "react";
import JTabla from "@/components/comunes/JTabla";

export const P = "var(--primary, #1a7f8e)";
export const inp: React.CSSProperties = { padding: "4px 8px", border: "none", borderBottom: "1px solid #999", fontSize: "0.9rem", outline: "none" };
export const box: React.CSSProperties = { padding: "5px 8px", border: "1px solid #ccc", borderRadius: 4, fontSize: "0.88rem" };
export const th: React.CSSProperties = { padding: "9px 8px", background: P, color: "#fff", textAlign: "left", fontSize: "0.82rem", position: "sticky", top: 0 };
export const td: React.CSSProperties = { padding: "7px 8px", borderBottom: "1px solid #eee", fontSize: "0.85rem" };
export const btn = (bg: string): React.CSSProperties => ({ background: bg, color: "#fff", border: "none", padding: "8px 20px", borderRadius: 5, cursor: "pointer", fontWeight: 600, fontSize: "0.93rem" });

export async function api<T = any>(url: string, method = "GET", body?: unknown): Promise<{ ok: boolean; status: number; data: T }> { // eslint-disable-line @typescript-eslint/no-explicit-any
  const r = await fetch(url, { method, headers: { Accept: "application/json", ...(body ? { "Content-Type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const data = await r.json().catch(() => ({}));
  return { ok: r.ok, status: r.status, data };
}
export const money = (n: unknown) => (Number(n) || 0).toFixed(2);

export const CSS_RESP_COMPRAS = `
@media screen and (max-width: 1023.98px){
.cz-wrap{padding:10px!important;box-sizing:border-box;max-width:100%}
.cz-bar{flex-wrap:wrap!important}
.cz-bar>*{min-width:0}
.cz-bar input,.cz-bar select{min-width:0}
.cz-bar button{min-height:40px}
.cz-tabs{flex-wrap:wrap!important}
.cz-tabs button{min-height:40px;flex:1 1 auto}
.cz-fila{flex-wrap:wrap!important;gap:8px 10px!important}
.cz-fila label{white-space:normal!important;flex:1 1 100%}
.cz-fila input,.cz-fila select{width:auto!important;flex:1 1 130px!important;min-width:0!important;box-sizing:border-box}
.cz-reg{flex-direction:column!important;height:auto!important;min-height:100%}
.cz-reg-main{overflow:visible!important;flex:none!important;width:100%}
.cz-reg-items{flex:none!important;min-height:180px;max-height:60vh}
.cz-reg-foot{flex-wrap:wrap!important;gap:10px!important}
.cz-reg-foot>span{flex-wrap:wrap!important}
.cz-reg-foot button{min-height:40px}
.cz-panel{width:100%!important;min-width:0!important;border-left:none!important;border-top:2px solid #ddd;max-height:75vh;height:75vh}
.cz-modal{max-width:100%!important;max-height:92vh;overflow:auto!important;box-sizing:border-box}
.cz-modal table{display:block;overflow-x:auto}
.cz-modal-bg{padding:8px;box-sizing:border-box}
.cz-grid2{flex-wrap:wrap!important}
.cz-grid2>div{flex:1 1 220px!important}
.cz-top{flex-wrap:wrap!important;justify-content:flex-start!important}
.cz-sum{flex-wrap:wrap!important;gap:6px 14px!important}
.cz-wrap button,.cz-reg button{min-height:38px}
.cz-aviso{flex-wrap:wrap!important;gap:8px;padding:10px 12px!important}
}
@media screen and (max-width: 767.98px){
.cz-wrap input,.cz-wrap select,.cz-wrap textarea,.cz-reg input,.cz-reg select,.cz-reg textarea,.cz-modal input,.cz-modal select{font-size:16px!important}
.cz-bar>*{flex:1 1 100%!important;width:100%!important}
.cz-bar>button{flex:1 1 auto!important;width:auto!important}
.cz-fila input,.cz-fila select{flex:1 1 100%!important}
.cz-grid2>div{flex:1 1 100%!important}
.cz-modal{width:100%!important}
.cz-reg-foot{flex-direction:column!important;align-items:stretch!important}
}
@media screen and (max-width:1023.98px){
.cz-wrap{height:auto!important;min-height:100%}
.cz-wrap div:has(>.jx-tabla),.cz-panel div:has(>.jx-tabla){min-width:0!important;max-width:100%}
.jx-tabla{width:100%;max-width:100%;min-width:0;overflow-x:auto;touch-action:manipulation}
.jx-tabla td button{white-space:nowrap;min-width:36px}
.cz-reg-items{overflow:auto!important;-webkit-overflow-scrolling:touch}
.cz-reg-items>table{min-width:860px}
.cz-notif{left:10px!important;right:10px!important;top:10px!important;text-align:center}
.cz-badge{right:10px!important;bottom:10px!important}
.cz-bar>.cz-menu{position:absolute;top:100%!important;right:0;width:auto!important;flex:none!important;min-width:190px}
.cz-sug>div{padding:10px 8px!important;font-size:14px!important}
.cz-modal .cz-lotes-t{display:table;width:100%}
.cz-lotes-t td input{min-width:90px;box-sizing:border-box}
.cz-modal-foot{flex-wrap:wrap!important;gap:10px}
.cz-anular{max-height:92vh;overflow:auto;box-sizing:border-box}
.cz-anular input{box-sizing:border-box}
}
@media screen and (max-width:767.98px){
.cz-bar label>input,.cz-bar label>select{width:100%;box-sizing:border-box}
.cz-reg-foot>span>button{flex:1 1 auto}
.cz-modal-foot>*{flex:1 1 auto;text-align:center}
.cz-pp-grid{grid-template-columns:1fr!important}
.cz-pp-grid>*{grid-column:auto!important}
.cz-modal .cz-lotes-t,.cz-lotes-t tbody{display:block}
.cz-lotes-t thead{display:none}
.cz-lotes-t tr{display:flex;flex-wrap:wrap;gap:6px;padding:8px 6px;border-bottom:1px solid #eee}
.cz-lotes-t td{padding:0!important}
.cz-lotes-t td:nth-child(1){flex:1 1 100%}
.cz-lotes-t td:nth-child(1) input{width:100%!important}
.cz-lotes-t td:nth-child(2){flex:1 1 150px}
.cz-lotes-t td:nth-child(3){flex:0 0 90px}
.cz-lotes-t td:nth-child(3) input{width:100%!important}
.cz-lotes-t td:nth-child(4){margin-left:auto}
.cz-lotes-t td:nth-child(2)::before,.cz-lotes-t td:nth-child(3)::before{display:block;font-size:11px;color:#666}
.cz-lotes-t td:nth-child(2)::before{content:"Vencimiento"}
.cz-lotes-t td:nth-child(3)::before{content:"Cantidad"}
}
`;
export function RespCompras() {
  // Doble toque en filas de tabla -> dispara dblclick (solo táctil / pantallas <1024px). Inerte en escritorio con ratón.
  React.useEffect(() => {
    let ult = 0, ultTr: Element | null = null, nativo = 0;
    const onDbl = () => { nativo = Date.now(); };
    const onEnd = (e: TouchEvent) => {
      if (!(window.innerWidth < 1024 || window.matchMedia("(pointer:coarse)").matches)) return;
      const td = (e.target as Element | null)?.closest?.(".jx-tabla tbody td[data-y]");
      const tr = td?.parentElement;
      if (!td || !tr) { ult = 0; return; }
      const t = Date.now();
      if (tr === ultTr && t - ult < 350) {
        ult = 0;
        setTimeout(() => { if (Date.now() - nativo > 400) td.dispatchEvent(new MouseEvent("dblclick", { bubbles: true, cancelable: true })); }, 120);
      } else { ult = t; ultTr = tr; }
    };
    document.addEventListener("dblclick", onDbl, true);
    document.addEventListener("touchend", onEnd, true);
    return () => { document.removeEventListener("dblclick", onDbl, true); document.removeEventListener("touchend", onEnd, true); };
  }, []);
  return <style dangerouslySetInnerHTML={{ __html: CSS_RESP_COMPRAS }} />;
}

export function Tabla({ cols, rows, onRow, onDbl, informe }: { informe?: InformeTabla; cols: string[]; rows: React.ReactNode[][]; onRow?: (i: number) => void; sel?: number | null; onDbl?: (i: number) => void }) {
  // Tabla jspreadsheet (selección de fila, doble clic, flechas, orden por columna).
  return <JTabla informe={informe} cols={cols.map((c) => ({ titulo: c }))} rows={rows} onRow={onRow} onDbl={onDbl} />;
}

/** Autoguardado en localStorage (7 días), igual que _autoSaveBadge/_autoSaveBanner del original. */
export function useBorrador<T>(key: string, valor: T, vacio: (v: T) => boolean, restaurar: (v: T) => void) {
  const [banner, setBanner] = React.useState(false);
  const [badge, setBadge] = React.useState(false);
  const listo = React.useRef(false);
  React.useEffect(() => {
    try {
      const raw = localStorage.getItem(key);
      if (raw) {
        const d = JSON.parse(raw);
        if (d.ts && Date.now() - d.ts > 7 * 24 * 3600000) localStorage.removeItem(key);
        else { restaurar(d.v as T); setBanner(true); }
      }
    } catch {}
    listo.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  React.useEffect(() => {
    if (!listo.current) return;
    if (vacio(valor)) { localStorage.removeItem(key); return; }
    localStorage.setItem(key, JSON.stringify({ v: valor, ts: Date.now() }));
    setBadge(true); const t = setTimeout(() => setBadge(false), 2500); return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(valor)]);
  return {
    limpiar: () => { localStorage.removeItem(key); setBanner(false); },
    guardarAhora: () => localStorage.setItem(key, JSON.stringify({ v: valor, ts: Date.now() })),
    aviso: (
      <>
        {banner && (
          <div className="cz-aviso" style={{ position: "fixed", top: 0, left: 0, right: 0, background: "#FFF3CD", color: "#856404", padding: "12px 20px", borderBottom: "2px solid #FFE082", zIndex: 10000, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span><strong>Encontramos un borrador guardado.</strong> Puedes continuar desde donde lo dejaste.</span>
            <span style={{ display: "flex", gap: 8 }}>
              <button onClick={() => { localStorage.removeItem(key); restaurar(null as unknown as T); setBanner(false); }} style={btn("#6c757d")}>Descartar</button>
              <button onClick={() => setBanner(false)} style={btn("#007bff")}>Continuar</button>
            </span>
          </div>
        )}
        {badge && <div className="cz-badge" style={{ position: "fixed", bottom: 20, right: 20, background: "#4CAF50", color: "#fff", padding: "12px 16px", borderRadius: 4, zIndex: 9999, fontWeight: 600, fontSize: "0.85rem", pointerEvents: "none" }}>Guardado en borrador</div>}
      </>
    ),
  };
}
