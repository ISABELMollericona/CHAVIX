"use client";
import { useState } from "react";

// Port de partials/selector_sucursal.blade.php (selector del encabezado; solo con multisucursal encendido).
export type SucursalOpt = { id: number; nombre: string; tipo: string; codigo_sin: number | null };
export const etiquetaSucursal = (s: SucursalOpt) => s.nombre + (s.tipo === "ALMACEN" ? " (almacén)" : ` (Suc ${s.codigo_sin ?? 0})`);

export default function SelectorSucursal({ lista, seleccion, puedeVerTodas, apagadoPendiente }: {
  lista: SucursalOpt[]; seleccion: number; puedeVerTodas: boolean; apagadoPendiente?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  async function cambiar(id: string) {
    setBusy(true);
    try {
      const r = await fetch("/api/sucursales/activa", {
        method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ sucursal_id: parseInt(id, 10) }),
      }).then((x) => x.json());
      if (!r.success) { alert(r.message || "No se pudo cambiar de sucursal."); setBusy(false); return; }
      location.reload();
    } catch { alert("No se pudo cambiar de sucursal."); setBusy(false); }
  }
  return (
    <div id="chavix-sucursal" style={{ display: "flex", alignItems: "center", gap: 6, marginRight: 8 }}>
      <i className="fas fa-store" style={{ fontSize: 14, color: "#8899aa" }} aria-hidden="true" />
      <select aria-label="Sucursal" disabled={busy} value={seleccion} onChange={(e) => cambiar(e.target.value)}
        style={{ background: "#22344a", color: "#e0e8f0", border: "1px solid #2a3f55", borderRadius: 6, fontSize: 12, padding: "3px 6px", maxWidth: 190 }}>
        {puedeVerTodas && <option value={0}>Todas (consolidado)</option>}
        {lista.map((s) => <option key={s.id} value={s.id}>{etiquetaSucursal(s)}</option>)}
      </select>
      {seleccion === 0 && <span title="Vista consolidada: solo lectura. Elija una sucursal para vender, abrir caja o mover stock." style={{ fontSize: 10, color: "#fbbf24", whiteSpace: "nowrap" }}>solo lectura</span>}
      {apagadoPendiente && <span title="El proveedor desactivó el modo multisucursal. Traspase el stock a la principal y cierre las cajas de las demás sucursales para completar el cambio." style={{ fontSize: 10, color: "#f87171", whiteSpace: "nowrap" }}><i className="fas fa-triangle-exclamation" aria-hidden="true" /> consolidar</span>}
    </div>
  );
}
