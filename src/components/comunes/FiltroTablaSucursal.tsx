"use client";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { etiquetaSucursal, type SucursalOpt } from "./SelectorSucursal";

// Port de partials/filtro_tabla_sucursal.blade.php: "Ver datos de" (?filtro_sucursal=N, solo lectura).
// La página lee el parámetro y lo aplica a sus consultas (el interceptor de fetch del original no se replica).
export default function FiltroTablaSucursal({ lista, seleccion, puedeVerTodas }: { lista: SucursalOpt[]; seleccion: number; puedeVerTodas: boolean }) {
  const router = useRouter(); const path = usePathname(); const sp = useSearchParams();
  const raw = sp.get("filtro_sucursal");
  const filtro = raw !== null && /^\d+$/.test(raw) ? Number(raw) : null;
  const enTodas = seleccion === 0;
  const actual = enTodas ? null : lista.find((s) => s.id === seleccion);
  const nombreActual = enTodas ? "Todas (consolidado)" : actual ? etiquetaSucursal(actual) : "sucursal actual";
  function cambiar(v: string) {
    const p = new URLSearchParams(sp.toString());
    if (v === "") p.delete("filtro_sucursal"); else p.set("filtro_sucursal", v);
    router.push(p.size ? `${path}?${p}` : path);
  }
  return (
    <div id="chavix-filtro-tabla" title="Filtra las tablas de esta página por sucursal. Las operaciones se registran en la sucursal del selector principal."
      style={{ display: "flex", alignItems: "center", gap: 8, height: 40, padding: "0 16px", background: "#fff", borderBottom: "1px solid #e2e8f0", fontSize: 12.5, color: "#475569", position: "sticky", top: 0, zIndex: 20 }}>
      <i className="fas fa-store" style={{ color: filtro !== null ? "#d97706" : "#0d6e8a" }} aria-hidden="true" />
      <label htmlFor="chavix-filtro-tabla-select" style={{ margin: 0, fontWeight: 600 }}>Ver datos de:</label>
      <select id="chavix-filtro-tabla-select" value={filtro === null ? "" : String(filtro)} onChange={(e) => cambiar(e.target.value)}
        style={{ border: `1px solid ${filtro !== null ? "#f59e0b" : "#cbd5e1"}`, borderRadius: 6, background: filtro !== null ? "#fffbeb" : "#fff", color: "#1e293b", fontSize: 12.5, padding: "3px 8px", minWidth: 210 }}>
        <option value="">{nombreActual}</option>
        {puedeVerTodas && !enTodas && <option value="0">Todas (sumadas)</option>}
        {lista.filter((s) => enTodas || s.id !== seleccion).map((s) => <option key={s.id} value={s.id}>{etiquetaSucursal(s)}</option>)}
      </select>
      {filtro !== null
        ? <span style={{ marginLeft: "auto", fontSize: 11.5, color: "#92400e", background: "#fef3c7", borderRadius: 10, padding: "2px 10px" }}><i className="fas fa-eye" aria-hidden="true" /> Solo lectura · lo que registres se guarda en {nombreActual}</span>
        : enTodas && <span style={{ marginLeft: "auto", fontSize: 11.5, color: "#0369a1", background: "#e0f2fe", borderRadius: 10, padding: "2px 10px" }}><i className="fas fa-eye" aria-hidden="true" /> Vista consolidada de solo lectura</span>}
    </div>
  );
}
