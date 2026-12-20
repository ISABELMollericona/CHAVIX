"use client";
import { useEffect, useState } from "react";

// Port de partials/pos_disponibilidad_sucursales.blade.php: stock, vencimiento y precio de un producto por sucursal.
// Uso: <PosDisponibilidadModal productoId={id} onCerrar={…} />  (GET /api/sucursales/disponibilidad/{id}).
type Det = { cantidad: number; vence: string | null; vencido: boolean };
type Ubic = { nombre: string; tipo: string; codigo_sin: number | string | null; es_actual: boolean; stock: number; precio: string | number | null; precio_propio: boolean; detalle?: Det[] };
type Resp = { success: boolean; message?: string; producto: { nombre: string; precio_general: string | number }; ubicaciones: Ubic[]; stock_total: number };
const fecha = (f: string | null) => (f ? `${f.slice(8, 10)}/${f.slice(5, 7)}/${f.slice(0, 4)}` : "—");
const Chip = ({ t, bg, fg }: { t: string; bg: string; fg: string }) =>
  <span style={{ display: "inline-block", background: bg, color: fg, borderRadius: 10, padding: "0 7px", fontSize: 10.5, fontWeight: 600, lineHeight: "17px", marginLeft: 5, verticalAlign: 1 }}>{t}</span>;

export default function PosDisponibilidadModal({ productoId, onCerrar }: { productoId: number | null; onCerrar: () => void }) {
  const [r, setR] = useState<Resp | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!productoId) return;
    setR(null); setError("");
    fetch(`/api/sucursales/disponibilidad/${encodeURIComponent(productoId)}`, { headers: { Accept: "application/json" } }).then((x) => x.json())
      .then((j) => (j?.success ? setR(j) : setError(j?.message || "No se pudo consultar la disponibilidad."))).catch(() => setError("No se pudo consultar la disponibilidad."));
  }, [productoId]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onCerrar(); };
    document.addEventListener("keydown", k); return () => document.removeEventListener("keydown", k);
  }, [onCerrar]);
  if (!productoId) return null;
  const th = (t: string, a: "left" | "center" | "right") => <th style={{ padding: "4px 10px", textAlign: a, fontWeight: 600 }}>{t}</th>;
  return (
    <div role="dialog" aria-modal="true" onClick={(e) => { if (e.target === e.currentTarget) onCerrar(); }}
      style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.45)", zIndex: 100001, display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div className="chx-pos-box" style={{ background: "#fff", borderRadius: 10, padding: "16px 18px", width: "94%", maxWidth: 620, maxHeight: "88vh", overflow: "auto" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
          <h6 style={{ margin: 0, fontWeight: 600, color: "#1a2836" }}>{r?.producto.nombre ?? "Disponibilidad en sucursales"}</h6>
          <button type="button" aria-label="Cerrar" onClick={onCerrar} style={{ marginLeft: "auto", border: 0, background: "none", fontSize: 18, color: "#64748b", cursor: "pointer" }}>&times;</button>
        </div>
        <div style={{ fontSize: 12, color: "#64748b", marginBottom: 8 }}>{r ? `Precio general: Bs ${r.producto.precio_general} · Stock total: ${r.stock_total}` : ""}</div>
        <div style={{ fontSize: 12.5 }}>
          {error ? <div style={{ color: "#922b21" }}>{error}</div> : !r ? <div style={{ color: "#64748b" }}>Cargando…</div> : (<>
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead><tr style={{ color: "#64748b", fontSize: 10.5, letterSpacing: ".4px", textTransform: "uppercase", borderBottom: "1.5px solid #cbd5e1" }}>{th("Ubicación", "left")}{th("Stock", "center")}{th("Precio", "right")}{th("Vencimiento", "center")}</tr></thead>
              <tbody>{r.ubicaciones.map((u, ui) => {
                const sin = !(u.stock > 0); const det = u.detalle?.length ? u.detalle : [{ cantidad: 0, vence: null, vencido: false }];
                const celda = { padding: "5px 10px", lineHeight: 1.35 } as const; const fin = "1px solid #e2e8f0";
                return det.map((d, i) => {
                  const bb = i === det.length - 1 ? { borderBottom: fin } : {};
                  return (
                    <tr key={`${ui}-${i}`} style={u.es_actual ? { background: "#f0f9ff" } : undefined}>
                      {i === 0 && <td rowSpan={det.length} style={{ ...celda, verticalAlign: "middle", borderBottom: fin }}>
                        <span style={{ fontWeight: 600, color: sin ? "#94a3b8" : "#1e293b" }}>{u.nombre}</span>
                        {u.tipo === "ALMACEN" ? <Chip t="Almacén" bg="#fef3c7" fg="#92400e" /> : <Chip t={`Suc ${u.codigo_sin}`} bg="#e2e8f0" fg="#334155" />}
                        {u.es_actual && <Chip t="Actual" bg="#0d6e8a" fg="#fff" />}</td>}
                      <td style={{ ...celda, textAlign: "center", ...bb }}>{d.cantidad > 0 ? <span style={{ fontWeight: 600, color: "#047857" }}>{d.cantidad}</span> : <span style={{ color: "#cbd5e1" }}>0</span>}</td>
                      {i === 0 && <td rowSpan={det.length} style={{ ...celda, verticalAlign: "middle", textAlign: "right", borderBottom: fin }}>
                        {u.precio === null ? <span style={{ color: "#94a3b8" }}>no vende</span> : <><span style={{ fontWeight: 600, color: sin ? "#94a3b8" : "#1e293b" }}>Bs {u.precio}</span>{u.precio_propio && <Chip t="propio" bg="#fef3c7" fg="#92400e" />}</>}</td>}
                      <td style={{ ...celda, textAlign: "center", color: "#334155", ...bb }}>{d.cantidad <= 0 ? <span style={{ color: "#cbd5e1" }}>—</span> : d.vence === null ? <span style={{ color: "#94a3b8" }}>sin lote</span> : <>{fecha(d.vence)}{d.vencido && <Chip t="vencido" bg="#fee2e2" fg="#b91c1c" />}</>}</td>
                    </tr>);
                });
              })}</tbody>
            </table>
            <div style={{ fontSize: 11.5, color: "#64748b", marginTop: 8 }}>Para vender stock de otra sucursal, pídalo con un traspaso.</div></>)}
        </div>
      </div>
    </div>
  );
}
