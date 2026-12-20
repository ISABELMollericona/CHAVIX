"use client";
import React, { useEffect, useState } from "react";
import JTabla from "@/components/comunes/JTabla";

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
  const filas: React.ReactNode[][] = (r?.ubicaciones ?? []).flatMap((u, ui) => {
    const sin = !(u.stock > 0); const det = u.detalle?.length ? u.detalle : [{ cantidad: 0, vence: null, vencido: false }];
    return det.map((d, i) => [
      i === 0 ? <span key={`u${ui}`}><span style={{ fontWeight: 600, color: sin ? "#94a3b8" : "#1e293b" }}>{u.nombre}</span>
        {u.tipo === "ALMACEN" ? <Chip t="Almacén" bg="#fef3c7" fg="#92400e" /> : <Chip t={`Suc ${u.codigo_sin}`} bg="#e2e8f0" fg="#334155" />}
        {u.es_actual && <Chip t="Actual" bg="#0d6e8a" fg="#fff" />}</span> : "",
      d.cantidad > 0 ? <span key="c" style={{ fontWeight: 600, color: "#047857" }}>{d.cantidad}</span> : <span key="c" style={{ color: "#cbd5e1" }}>0</span>,
      i !== 0 ? "" : u.precio === null ? <span key="p" style={{ color: "#94a3b8" }}>no vende</span> : <span key="p"><span style={{ fontWeight: 600, color: sin ? "#94a3b8" : "#1e293b" }}>Bs {u.precio}</span>{u.precio_propio && <Chip t="propio" bg="#fef3c7" fg="#92400e" />}</span>,
      d.cantidad <= 0 ? <span key="v" style={{ color: "#cbd5e1" }}>—</span> : d.vence === null ? <span key="v" style={{ color: "#94a3b8" }}>sin lote</span> : <span key="v">{fecha(d.vence)}{d.vencido && <Chip t="vencido" bg="#fee2e2" fg="#b91c1c" />}</span>,
    ]);
  });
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
            <JTabla clave="pos_disponibilidad_sucursales" alto={Math.min(360, 40 + filas.length * 26)}
              cols={[{ titulo: "Ubicación", w: 230 }, { titulo: "Stock", w: 70, align: "center" }, { titulo: "Precio", w: 120, align: "right" }, { titulo: "Vencimiento", w: 140, align: "center" }]}
              rows={filas} />
            <div style={{ fontSize: 11.5, color: "#64748b", marginTop: 8 }}>Para vender stock de otra sucursal, pídalo con un traspaso.</div></>)}
        </div>
      </div>
    </div>
  );
}
