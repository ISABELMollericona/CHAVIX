"use client";
import { useMemo, useState } from "react";

// Reemplazo en React de frontend/src/app/components/lotes-agrupados (carpeta Angular vacía en el origen):
// lotes agrupados por producto, con total, vencimiento más próximo y filas expandibles por lote.
export type LoteFila = {
  id: number; idProducto: number; producto: string; codigo?: string | null; numeroLote: string;
  fechaVencimiento: string; cantidadActual: number; estado?: string;
};

const dias = (f: string) => Math.ceil((new Date(f + "T00:00:00").getTime() - Date.now()) / 86400000);
const fmt = (f: string) => (f ? `${f.slice(8, 10)}/${f.slice(5, 7)}/${f.slice(0, 4)}` : "—");
const color = (f: string) => { const d = dias(f); return d < 0 ? ["#fee2e2", "#b91c1c"] : d <= 90 ? ["#fef3c7", "#92400e"] : ["#e6f7ec", "#1a7a3f"]; };

export default function LotesAgrupados({ lotes, onSeleccionar, vacio = "Sin lotes disponibles." }: {
  lotes: LoteFila[]; onSeleccionar?: (l: LoteFila) => void; vacio?: string;
}) {
  const [abiertos, setAbiertos] = useState<Set<number>>(new Set());
  const grupos = useMemo(() => {
    const m = new Map<number, { id: number; nombre: string; codigo?: string | null; lotes: LoteFila[] }>();
    for (const l of lotes) {
      const g = m.get(l.idProducto) ?? { id: l.idProducto, nombre: l.producto, codigo: l.codigo, lotes: [] };
      g.lotes.push(l); m.set(l.idProducto, g);
    }
    return [...m.values()].map((g) => ({ ...g, lotes: g.lotes.sort((a, b) => a.fechaVencimiento.localeCompare(b.fechaVencimiento)),
      total: g.lotes.reduce((s, l) => s + l.cantidadActual, 0) })).sort((a, b) => a.nombre.localeCompare(b.nombre));
  }, [lotes]);
  const alternar = (id: number) => setAbiertos((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  if (!grupos.length) return <div style={{ color: "#64748b", fontSize: 13 }}>{vacio}</div>;
  return (
    <div style={{ fontSize: 13 }}>
      {grupos.map((g) => {
        const abierto = abiertos.has(g.id); const prox = g.lotes[0]; const [bg, fg] = color(prox.fechaVencimiento);
        return (
          <div key={g.id} style={{ border: "1px solid #d9e0ea", borderRadius: 8, marginBottom: 8, background: "#fff" }}>
            <button type="button" className="chx-lotes-head" onClick={() => alternar(g.id)} aria-expanded={abierto}
              style={{ width: "100%", display: "flex", alignItems: "center", gap: 10, padding: "8px 12px", border: 0, background: "none", cursor: "pointer", textAlign: "left" }}>
              <i className={`fa-solid fa-chevron-${abierto ? "down" : "right"}`} aria-hidden="true" />
              <strong style={{ flex: 1 }}>{g.nombre}{g.codigo ? <span style={{ color: "#64748b", fontWeight: 400 }}> · {g.codigo}</span> : null}</strong>
              <span>{g.lotes.length} lote(s)</span><span>Stock: <strong>{g.total}</strong></span>
              <span style={{ background: bg, color: fg, borderRadius: 10, padding: "1px 8px", fontSize: 11, fontWeight: 700 }}>Vence {fmt(prox.fechaVencimiento)}</span>
            </button>
            {abierto && (
              <table className="chx-lotes-tabla" style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5 }}>
                <thead><tr style={{ background: "#f3f6fa", textAlign: "left" }}><th style={{ padding: "5px 12px" }}>Lote</th><th>Vencimiento</th><th style={{ textAlign: "right" }}>Cantidad</th><th>Estado</th></tr></thead>
                <tbody>{g.lotes.map((l) => { const [b, f] = color(l.fechaVencimiento); return (
                  <tr key={l.id} onClick={() => onSeleccionar?.(l)} style={{ cursor: onSeleccionar ? "pointer" : "default", borderTop: "1px solid #eef1f5" }}>
                    <td style={{ padding: "5px 12px" }}>{l.numeroLote}</td>
                    <td><span style={{ background: b, color: f, borderRadius: 10, padding: "1px 8px", fontSize: 11, fontWeight: 700 }}>{fmt(l.fechaVencimiento)}</span></td>
                    <td style={{ textAlign: "right" }}>{l.cantidadActual}</td><td>{l.estado ?? ""}</td></tr>); })}</tbody>
              </table>)}
          </div>);
      })}
    </div>
  );
}
