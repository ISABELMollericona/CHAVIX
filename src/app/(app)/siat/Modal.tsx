"use client";
import React, { useEffect } from "react";

/** Ventana emergente oscura de los módulos SIAT (misma apariencia que las de Laravel). */
export default function Modal({ titulo, onClose, ancho = 460, children }: { titulo: string; onClose: () => void; ancho?: number; children: React.ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div onClick={(e) => { if (e.target === e.currentTarget) onClose(); }} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.6)", zIndex: 9999, display: "flex", alignItems: "center", justifyContent: "center", padding: 8 }}>
      <div role="dialog" aria-modal="true" aria-label={titulo} style={{ background: "#0f1b2d", color: "#c8d8e8", borderRadius: 12, width: "100%", maxWidth: ancho, maxHeight: "92vh", overflow: "auto", padding: "18px 20px", fontSize: 13 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, marginBottom: 14 }}>
          <strong style={{ fontSize: 14 }}>{titulo}</strong>
          <button type="button" aria-label="Cerrar" onClick={onClose} style={{ background: "none", border: "none", color: "#8899aa", fontSize: 20, cursor: "pointer" }}>✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}

export const campoM: React.CSSProperties = { width: "100%", padding: "7px 9px", borderRadius: 6, border: "1px solid #2a3d59", background: "#16243a", color: "#e6eef8", marginBottom: 12, boxSizing: "border-box" };
export const Etiqueta = ({ t, children }: { t: string; children: React.ReactNode }) => (
  <label style={{ display: "block", width: "100%", color: "#8899aa", fontSize: 11, fontWeight: 600 }}><span style={{ display: "block", marginBottom: 4 }}>{t}</span>{children}</label>
);

/** Bloque de texto (XML / JSON) con botón de copiar. */
export function Codigo({ texto }: { texto: string }) {
  return (
    <div>
      <pre style={{ background: "#081120", color: "#a9d1ff", padding: 10, borderRadius: 6, maxHeight: 360, overflow: "auto", fontSize: 11, whiteSpace: "pre-wrap", wordBreak: "break-all", textTransform: "none" }}>{texto || "—"}</pre>
      <button type="button" onClick={() => void navigator.clipboard.writeText(texto)} style={{ background: "rgba(255,255,255,.08)", color: "#c8d8e8", border: "1px solid rgba(255,255,255,.12)", borderRadius: 5, padding: "3px 10px", cursor: "pointer", fontSize: 12 }}>Copiar</button>
    </div>
  );
}
export const Pestanas = ({ lista, activa, onChange }: { lista: [string, string][]; activa: string; onChange: (k: string) => void }) => (
  <div style={{ display: "flex", gap: 4, flexWrap: "wrap", borderBottom: "1px solid #2a3d59", marginBottom: 10 }}>
    {lista.map(([k, l]) => <button type="button" key={k} onClick={() => onChange(k)} style={{ background: activa === k ? "rgba(79,195,247,.14)" : "transparent", color: activa === k ? "#4fc3f7" : "#64748b", border: "none", borderBottom: activa === k ? "2px solid #4fc3f7" : "2px solid transparent", padding: "7px 12px", fontWeight: 700, fontSize: 12, cursor: "pointer" }}>{l}</button>)}
  </div>
);
