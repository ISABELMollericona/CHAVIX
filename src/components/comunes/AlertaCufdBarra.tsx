"use client";
import { useState } from "react";

const boton: React.CSSProperties = { background: "rgba(255,255,255,0.15)", border: "1px solid rgba(255,255,255,0.4)", color: "#fff", fontSize: 12, fontWeight: 700, padding: "3px 10px", borderRadius: 5, cursor: "pointer" };

export default function AlertaCufdBarra({ mensaje, pv }: { mensaje: string; pv?: number }) {
  const [texto, setTexto] = useState(mensaje);
  const [enviando, setEnviando] = useState(false);
  const [visible, setVisible] = useState(true);
  if (!visible) return null;
  async function renovar() {
    setEnviando(true);
    try {
      const r = await fetch(`/api/siat/cufd?pv=${pv}`, { method: "POST" });
      const d = await r.json().catch(() => ({}));
      if (r.ok && d.success) return location.reload();
      setTexto(`No se pudo renovar el CUFD: ${d.mensaje ?? d.message ?? d.error ?? "error " + r.status}`);
    } catch { setTexto("No se pudo renovar el CUFD: error de conexión."); }
    setEnviando(false);
  }
  return (
    <div id="cufd-alerta-banner" style={{ background: "#dc2626", color: "#fff", padding: "6px 16px", fontSize: 12.5, fontWeight: 600, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap", position: "relative", zIndex: 9 }}>
      <span><i className="fas fa-times-circle" style={{ marginRight: 6 }} aria-hidden="true" />{texto}</span>
      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
        {pv !== undefined && <button type="button" style={boton} disabled={enviando} onClick={renovar}><i className="fas fa-sync-alt" style={{ marginRight: 4 }} aria-hidden="true" />{enviando ? "Renovando…" : "Renovar CUFD"}</button>}
        <button type="button" style={boton} aria-label="Cerrar" onClick={() => setVisible(false)}><i className="fa-solid fa-xmark" aria-hidden="true" /></button>
      </div>
    </div>
  );
}
