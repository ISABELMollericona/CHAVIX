"use client";
import { createContext, useCallback, useContext, useState, type ReactNode } from "react";

export const fmt = (n: unknown) => (parseFloat(String(n ?? 0)) || 0).toLocaleString("es-BO", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const trunc = (s: unknown, n: number) => { const t = String(s ?? ""); return t.length > n ? t.slice(0, n) + "..." : t; };
export const hoy = () => new Date(Date.now() - 4 * 3600_000).toISOString().slice(0, 10);
export const inicioMes = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1, 12).toISOString().slice(0, 10); };

/* eslint-disable @typescript-eslint/no-explicit-any */
export async function api(url: string, opt?: { method?: string; body?: unknown; form?: FormData }): Promise<any> {
  const r = await fetch(url, {
    method: opt?.method ?? "GET",
    headers: opt?.body !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: opt?.form ?? (opt?.body !== undefined ? JSON.stringify(opt.body) : undefined),
  });
  try { return await r.json(); } catch { return { success: false, error: "Respuesta inválida (" + r.status + ")" }; }
}
export const msgErr = (r: any) => r?.error || r?.message || "Error al procesar";
// El shell reemplaza window.confirm por un modal que devuelve una Promesa: siempre hay que esperarla.
export const confirmar = async (mensaje: string): Promise<boolean> => !!(await window.confirm(mensaje));

const Ctx = createContext<(m: string, t?: "success" | "danger" | "warning" | "info") => void>(() => {});
export const useAlerta = () => useContext(Ctx);
const COL = { success: "#27ae60", danger: "#c0392b", warning: "#e67e22", info: "#2980b9" };

export function Alertas({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<{ id: number; m: string; t: keyof typeof COL }[]>([]);
  const add = useCallback((m: string, t: keyof typeof COL = "info") => {
    const id = Date.now() + Math.random();
    setItems((x) => [...x, { id, m, t }]);
    setTimeout(() => setItems((x) => x.filter((i) => i.id !== id)), 4000);
  }, []);
  return (
    <Ctx.Provider value={add}>
      {children}
      <div className="fz-alertas">{items.map((i) => <div key={i.id} className="fz-alerta" style={{ background: COL[i.t] }}>{i.m}</div>)}</div>
    </Ctx.Provider>
  );
}

export function Modal({ titulo, icono, clase = "", ancho = 520, onClose, children, pie }: {
  titulo: string; icono?: string; clase?: string; ancho?: number; onClose: () => void; children: ReactNode; pie?: ReactNode;
}) {
  return (
    <div className="fz-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="fz-modal" style={{ maxWidth: ancho }}>
        <div className={"fz-modal-h " + clase}><span>{icono && <i className={"fas " + icono} />} {titulo}</span><button onClick={onClose} aria-label="Cerrar">×</button></div>
        <div className="fz-modal-b fz-form">{children}</div>
        {pie && <div className="fz-modal-f">{pie}</div>}
      </div>
    </div>
  );
}

export const Badge = ({ v }: { v: string }) => <span className={"fz-badge " + v}>{v}</span>;
// La base guarda las marcas de tiempo en UTC; si llegan sin zona se leen como UTC y se muestran en hora local (Bolivia).
const aFecha = (iso: string) => new Date(/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(iso) ? iso.replace(" ", "T") + "Z" : iso);
export const fecha = (iso?: string) => (iso ? aFecha(iso).toLocaleDateString("es-BO") + " " + aFecha(iso).toLocaleTimeString("es-BO", { hour: "2-digit", minute: "2-digit" }) : "—");
