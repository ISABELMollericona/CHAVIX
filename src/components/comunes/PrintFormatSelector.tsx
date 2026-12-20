"use client";
import { useEffect } from "react";

// Port de modals/print-format-selector.blade.php. Uso: <PrintFormatSelector abierto onElegir={(f)=>…} onCerrar={…} />
export type FormatoImpresion = "letter" | "thermal";

export default function PrintFormatSelector({ abierto, onElegir, onCerrar }: {
  abierto: boolean; onElegir: (f: FormatoImpresion) => void; onCerrar: () => void;
}) {
  useEffect(() => {
    if (!abierto) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onCerrar(); };
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [abierto, onCerrar]);
  if (!abierto) return null;
  const opcion = (f: FormatoImpresion, icono: string, color: string, fondo: string, titulo: string, d1: string, d2: string) => (
    <div role="button" tabIndex={0} onClick={() => { onElegir(f); onCerrar(); }}
      onKeyDown={(e) => { if (e.key === "Enter") { onElegir(f); onCerrar(); } }}
      className="pfs-op" style={{ ["--hov" as string]: color, ["--hovbg" as string]: fondo }}>
      <div style={{ display: "flex", alignItems: "center", gap: 15 }}>
        <div style={{ fontSize: "2.5rem", color }}><i className={`fa-solid ${icono}`} aria-hidden="true" /></div>
        <div>
          <h3 style={{ margin: "0 0 5px", color: "#2c3e50", fontSize: "1.05rem", fontWeight: 600 }}>{titulo}</h3>
          <p style={{ margin: 0, color: "#888", fontSize: "0.9rem" }}>{d1}<br />{d2}</p>
        </div>
      </div>
    </div>
  );
  return (
    <div onClick={(e) => { if (e.target === e.currentTarget) onCerrar(); }}
      style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.5)", zIndex: 9999, display: "flex", alignItems: "center", justifyContent: "center" }}>
      <style>{`.pfs-op{cursor:pointer;border:2px solid #e0e0e0;border-radius:6px;padding:18px;margin-bottom:15px;transition:all .3s ease;background:#f9f9f9}
.pfs-op:hover{border-color:var(--hov);background:var(--hovbg)}@keyframes pfsDown{from{opacity:0;transform:translateY(-20px)}to{opacity:1;transform:none}}
@media screen and (max-width:767.98px){.pfs-box{max-height:92vh;overflow-y:auto;padding:18px!important}.pfs-op{padding:14px}}`}</style>
      <div className="pfs-box" style={{ background: "#fff", borderRadius: 8, boxShadow: "0 4px 20px rgba(0,0,0,.3)", maxWidth: 450, width: "90%", padding: 30, animation: "pfsDown .3s ease-out" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 25, borderBottom: "2px solid #f0f0f0", paddingBottom: 15 }}>
          <h2 style={{ margin: 0, color: "#2c3e50", fontSize: "1.3rem" }}><i className="fa-solid fa-clipboard-list" aria-hidden="true" /> Seleccionar Formato de Impresión</h2>
          <button aria-label="Cerrar" onClick={onCerrar} style={{ background: "none", border: "none", fontSize: "1.5rem", cursor: "pointer", color: "#999" }}><i className="fa-solid fa-xmark" aria-hidden="true" /></button>
        </div>
        <div style={{ marginBottom: 25 }}>
          <p style={{ color: "#666", fontSize: "0.95rem", marginBottom: 20 }}>Elige el formato en el que deseas imprimir el documento:</p>
          {opcion("letter", "fa-file-lines", "#007bff", "#e7f3ff", "Hoja Carta", "Formato estándar 8.5\" × 11\"", "Ideal para archivo y referencia")}
          {opcion("thermal", "fa-receipt", "#28a745", "#e8f5e9", "Ticket", "Papel térmico de 80 mm", "Para impresoras de tickets")}
        </div>
        <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", borderTop: "1px solid #f0f0f0", paddingTop: 15 }}>
          <button onClick={onCerrar} style={{ background: "#6c757d", color: "#fff", border: "none", padding: "10px 20px", borderRadius: 4, cursor: "pointer", fontSize: "0.95rem", fontWeight: 600 }}>Cancelar</button>
        </div>
      </div>
    </div>
  );
}
