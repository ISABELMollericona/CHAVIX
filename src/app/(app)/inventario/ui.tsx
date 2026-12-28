"use client";
import type { InformeTabla } from "@/components/comunes/JTabla";
import JTabla from "@/components/comunes/JTabla";
import { useCallback, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";

// Estilos equivalentes a las vistas Blade originales (barra de búsqueda, tabla, botones inferiores, modal).
export const btn = (bg: string): CSSProperties => ({ background: bg, color: "#fff", border: "none", padding: "8px 20px", borderRadius: 5, cursor: "pointer", fontWeight: 600, fontSize: "0.93rem" });
export const input: CSSProperties = { width: "100%", padding: 8, border: "1px solid #ccc", borderRadius: 5, fontSize: "1rem", boxSizing: "border-box" };
const wrap: CSSProperties = { padding: 20, fontFamily: "'Segoe UI', Arial, sans-serif", display: "flex", flexDirection: "column", gap: 12, minHeight: "calc(100vh - 60px)" };

// Marca de cada envío que no llegó a confirmarse: si se vuelve a guardar lo mismo, el servidor lo reconoce.
const marcas = new Map<string, string>();
export async function enviarUnaVez<T = any>(url: string, body: unknown): Promise<T> { // eslint-disable-line @typescript-eslint/no-explicit-any
  const firma = url + JSON.stringify(body);
  const marca = marcas.get(firma) ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
  marcas.set(firma, marca);
  const respuesta = await api<T>(url, "POST", body, { "x-envio": marca });
  marcas.delete(firma);
  return respuesta;
}

export async function api<T = any>(url: string, method = "GET", body?: unknown, extra: Record<string, string> = {}): Promise<T> { // eslint-disable-line @typescript-eslint/no-explicit-any
  const r = await fetch(url, { method, headers: body ? { "Content-Type": "application/json", ...extra } : extra, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.success === false) {
    const errs = j.errors ? Object.values(j.errors as Record<string, string[]>).flat().join("\n") : "";
    throw new Error(errs || j.message || j.error || `Error ${r.status}`);
  }
  return j;
}

export function Modal({ titulo, onClose, children }: { titulo: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="inv-modal-ov" style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.35)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div className="inv-modal" style={{ background: "#fff", padding: "28px 32px", borderRadius: 10, minWidth: 380, maxWidth: 560, width: "90vw", position: "relative", maxHeight: "90vh", overflow: "auto", boxShadow: "0 8px 32px rgba(0,0,0,0.18)" }}>
        <span role="button" aria-label="Cerrar" onClick={onClose} style={{ position: "absolute", top: 10, right: 18, cursor: "pointer", fontSize: "1.5rem", color: "#888" }}>×</span>
        <h3 style={{ marginTop: 0, color: "var(--primary, #0d6efd)" }}>{titulo}</h3>
        {children}
      </div>
    </div>
  );
}

export function Campo({ label, req, children }: { label: string; req?: boolean; children: ReactNode }) {
  return <div style={{ marginBottom: 14 }}><label style={{ fontWeight: 600, display: "block", marginBottom: 4 }}>{label}{req && <span style={{ color: "red" }}> *</span>}</label>{children}</div>;
}

export type Col<T> = { titulo: string; w?: number; ver: (r: T) => ReactNode; align?: "center" | "right" };

/** Tabla con buscador (equivale a la tabla jspreadsheet de las vistas originales). */
export function Tabla<T extends { id?: number }>({ cols, filas, sel, onSel, onDbl, onMenu, buscar = true, extra, informe, visibles }: {
  cols: Col<T>[]; filas: T[]; sel?: number | null; onSel?: (id: number) => void; onDbl?: (f: T) => void; onMenu?: (f: T, x: number, y: number) => void; buscar?: boolean; extra?: ReactNode; informe?: InformeTabla;
  /** Recibe las filas que quedan tras buscar, para exportar solo lo que se ve. */
  visibles?: { current: T[] };
}) {
  const [q, setQ] = useState("");
  const vis = useMemo(() => (q ? filas.filter((f) => cols.some((c) => String(c.ver(f) ?? "").toLowerCase().includes(q.toLowerCase()))) : filas), [q, filas, cols]);
  if (visibles) visibles.current = vis;
  return (
    <>
      {buscar && (
        <div className="inv-tabla-buscar" style={{ flexShrink: 0 }}>
          <label style={{ display: "block", marginBottom: 6, color: "#555", fontSize: "0.9rem" }}>Buscar en la tabla</label>
          <div style={{ display: "flex", gap: 8 }}>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar..." style={{ ...input, flex: 1, padding: "8px 12px" }} />
            {extra}
          </div>
        </div>
      )}
      <div style={{ display: "contents" }} onContextMenu={(e) => {
        if (!onMenu) return;
        const td = (e.target as HTMLElement).closest("tbody td[data-y]") as HTMLElement | null;
        const hoja = (td?.closest(".jx-tabla") as any)?._jspreadsheet; // eslint-disable-line @typescript-eslint/no-explicit-any
        const i = td && hoja ? Number(hoja.getValueFromCoords(0, Number(td.dataset.y))) : NaN;
        if (!vis[i]) return;
        e.preventDefault(); if (vis[i].id) onSel?.(vis[i].id!); onMenu(vis[i], e.clientX, e.clientY);
      }}>
        <JTabla informe={informe} cols={cols.map((c) => ({ titulo: c.titulo, w: c.w, align: c.align }))} rows={vis.map((f) => cols.map((c) => c.ver(f)))}
          onRow={(i) => { const id = vis[i]?.id; if (id) onSel?.(id); }} onDbl={(i) => onDbl?.(vis[i])} />
      </div>
    </>
  );
}

// Estilos responsive: solo aplican en tablet/móvil (<1024px); en escritorio no cambia nada.
const RESP_CSS = `
@media screen and (max-width: 1023.98px) {
  .inv-page { padding: 14px !important; min-height: 0 !important; max-width: 100%; min-width: 0; box-sizing: border-box; overflow-x: hidden; }
  .inv-page > * { min-width: 0; max-width: 100%; }
  .inv-page > div { flex-wrap: wrap; }
  .inv-page h2 { font-size: 1.3rem; }
  .inv-page select, .inv-page input:not([type=checkbox]), .inv-page button, .inv-page a { min-height: 40px; box-sizing: border-box; }
  .inv-tabla-wrap { min-height: 200px !important; -webkit-overflow-scrolling: touch; }
  .inv-tabla th, .inv-tabla td { white-space: nowrap; }
  .inv-tabla button { min-height: 34px; padding: 4px 10px; }
  .inv-modal-ov { align-items: flex-start !important; overflow-y: auto; }
  .inv-modal { min-width: 0 !important; width: min(100%, 560px) !important; max-width: 100% !important; max-height: 100vh !important; padding: 20px 16px !important; box-sizing: border-box; border-radius: 8px !important; }
  .inv-modal input:not([type=checkbox]), .inv-modal select { min-height: 40px; }
  .inv-modal h3 { padding-right: 28px; }
  .inv-modal [role=button] { font-size: 1.8rem !important; padding: 0 6px; }
  /* Columna fija (data-x="2" = 2.ª columna visible; data-x="0" es el índice oculto de JTabla). */
  .inv-col-fija .jexcel > thead > tr > td[data-x="2"], .inv-col-fija .jexcel > tbody > tr > td[data-x="2"] { position: sticky; left: 0; box-shadow: 2px 0 3px -1px rgba(0,0,0,0.15); }
  .inv-col-fija .jexcel > tbody > tr > td[data-x="2"] { z-index: 1; max-width: 150px; overflow: hidden; text-overflow: ellipsis; }
  .inv-col-fija .jexcel > thead > tr > td[data-x="2"] { z-index: 3; }
}
@media screen and (max-width: 767.98px) {
  .inv-page { padding: 10px !important; gap: 10px !important; }
  .inv-page > select { width: 100% !important; font-size: 16px !important; }
  .inv-page > div > select, .inv-page > div > input:not([type=checkbox]), .inv-tabla-buscar input { width: 100% !important; flex: 1 1 100%; font-size: 16px !important; }
  .inv-page > div > button, .inv-page > div > a { flex: 1 1 auto; text-align: center; display: inline-flex; align-items: center; justify-content: center; }
  .inv-tabla-buscar > div { flex-wrap: wrap; }
  .inv-tabla-buscar > div > input { width: 100% !important; flex: 1 1 100% !important; }
  .inv-modal { width: 100% !important; }
  .inv-modal input:not([type=checkbox]), .inv-modal select { font-size: 16px !important; }
  .inv-modal form > div[style*="text-align"] { display: flex; gap: 8px; justify-content: flex-end; }
}
`;
// Avisos no bloqueantes (reemplazan a alert()): un alert() nativo congela la UI y deja el modal abierto hasta que se cierra el diálogo.
type Aviso = { id: number; msg: string; error: boolean };
let avisoSeq = 0; let avisos: Aviso[] = []; const oyentes = new Set<() => void>();
const emitir = () => oyentes.forEach((f) => f());
export function notificar(msg: string, error = false) {
  const a = { id: ++avisoSeq, msg, error }; avisos = [...avisos, a]; emitir();
  setTimeout(() => { avisos = avisos.filter((x) => x.id !== a.id); emitir(); }, error ? 8000 : 4500);
}
function Avisos() {
  const [, forzar] = useState(0);
  useEffect(() => { const f = () => forzar((n) => n + 1); oyentes.add(f); return () => { oyentes.delete(f); }; }, []);
  if (!avisos.length) return null;
  return (
    <div role="status" aria-live="polite" style={{ position: "fixed", top: 70, right: 20, zIndex: 3000, display: "flex", flexDirection: "column", gap: 8, maxWidth: 380 }}>
      {avisos.map((a) => <div key={a.id} style={{ background: a.error ? "#c62828" : "#2e7d32", color: "#fff", padding: "10px 14px", borderRadius: 6, boxShadow: "0 4px 14px rgba(0,0,0,.25)", whiteSpace: "pre-line" }}>{a.msg}</div>)}
    </div>
  );
}
export function Pagina({ children, colFija }: { children: ReactNode; colFija?: boolean }) { return <div className={colFija ? "inv-page inv-col-fija" : "inv-page"} style={wrap}><style dangerouslySetInnerHTML={{ __html: RESP_CSS }} /><Avisos />{children}</div>; }

/** Carga una URL JSON y la mantiene; `cargar()` recarga. */
export function useApi<T>(url: string | null, pick: (j: any) => T, vacio: T) { // eslint-disable-line @typescript-eslint/no-explicit-any
  const [datos, setDatos] = useState<T>(vacio);
  const [error, setError] = useState("");
  const cargar = useCallback(async () => {
    if (!url) return;
    try { setDatos(pick(await api(url))); setError(""); } catch (e) { setError((e as Error).message); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url]);
  useEffect(() => { void cargar(); }, [cargar]);
  return { datos, error, cargar };
}

export const Estado = ({ e }: { e?: string }) => {
  const v = String(e ?? ""); const ok = ["ACTIVO", "1", "ACTIVA", "RECIBIDO", "PROCESADA"].includes(v.toUpperCase());
  return <span style={{ color: ok ? "#2e7d32" : "#c62828", fontWeight: 600 }}>{["1", "ACTIVO"].includes(v) ? "ACTIVO" : v === "0" ? "INACTIVO" : v}</span>;
};

// El shell reemplaza window.confirm por un modal que devuelve una Promesa: siempre hay que esperarla.
export const confirmar = async (mensaje: string): Promise<boolean> => !!(await window.confirm(mensaje));
