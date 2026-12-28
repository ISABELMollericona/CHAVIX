"use client";
import { exportarInforme } from "@/components/comunes/BotonesExportar";
import React from "react";
import { api, btn, box, Tabla, useBorrador, RespCompras } from "../ui";

type Prov = { id?: number; tipo_documento: string; numero_documento: string; nombre_fiscal: string; telefono: string; email: string; direccion: string; contacto: string; estado: string };
const vacio: Prov = { tipo_documento: "NIT", numero_documento: "", nombre_fiscal: "", telefono: "", email: "", direccion: "", contacto: "", estado: "ACTIVO" };
const col = ["tipo_documento", "numero_documento", "nombre_fiscal", "telefono", "estado"] as const;
const lbl: React.CSSProperties = { fontWeight: 600, display: "block", marginBottom: 6, fontSize: 12, color: "#495057", textTransform: "uppercase" };
const fld: React.CSSProperties = { width: "100%", padding: "8px 12px", border: "1.5px solid #dee2e6", borderRadius: 6, fontSize: 13, boxSizing: "border-box" };

export default function Proveedores() {
  const [lista, setLista] = React.useState<Prov[]>([]);
  const [colBus, setColBus] = React.useState<(typeof col)[number]>("nombre_fiscal");
  const [q, setQ] = React.useState("");
  const [sel, setSel] = React.useState<number | null>(null);
  const [modal, setModal] = React.useState(false);
  const [f, setF] = React.useState<Prov>(vacio);
  const [menu, setMenu] = React.useState(false);
  const [sub, setSub] = React.useState<"importar" | "exportar" | null>(null);
  const restaurado = React.useRef(false); // borrador recuperado al entrar: lo muestra el próximo "Agregar nuevo"
  const cargar = React.useCallback(async () => { const r = await api("/api/proveedores"); setLista(r.data.proveedores ?? []); setSel(null); }, []);
  // La selección es un índice de la lista filtrada: al cambiar el filtro deja de ser válida.
  React.useEffect(() => setSel(null), [q, colBus]);
  React.useEffect(() => { cargar(); }, [cargar]);
  const b = useBorrador<Prov>("proveedorTemporal", f, (v) => !!v.id || !v.nombre_fiscal, (v) => { restaurado.current = !!v; setF(v ?? vacio); });
  // El estado se compara desde el inicio: "activo" está contenido en "inactivo".
  const vis = lista.filter((p) => { const v = String(p[colBus] ?? "").toLowerCase(), t = q.trim().toLowerCase(); return colBus === "estado" ? v.startsWith(t) : v.includes(t); });
  const abrir = (p?: Prov) => {
    if (p) setF({ ...vacio, ...p }); else if (!restaurado.current) setF(vacio);
    restaurado.current = false; setModal(true);
  };
  const guardando = React.useRef(false); // un doble clic en Guardar no debe crear dos proveedores
  const guardar = async () => {
    if (guardando.current) return;
    guardando.current = true;
    try {
      const r = await api(f.id ? `/api/proveedores/${f.id}` : "/api/proveedores", f.id ? "PUT" : "POST", f);
      if (r.data.success) { b.limpiar(); setModal(false); setF(vacio); cargar(); } else alert(r.data.message || "Error al guardar");
    } catch { alert("No se pudo guardar. Revise su conexión e intente de nuevo."); }
    finally { guardando.current = false; }
  };
  const toggle = async () => {
    const p = vis[sel ?? -1]; if (!p) return alert("Selecciona un proveedor primero");
    if (!(await confirm(`¿${p.estado === "ACTIVO" ? "Inactivar" : "Activar"} el proveedor "${p.nombre_fiscal}"?`))) return;
    const r = await api(`/api/proveedores/${p.id}`, "PATCH"); if (r.data.success) cargar(); else alert(r.data.message || "Error");
  };
  const exportar = () => {
    const X = (window as any).XLSX; // eslint-disable-line @typescript-eslint/no-explicit-any
    if (!X) return alert("La librería de Excel todavía se está cargando. Intente de nuevo.");
    const ws = X.utils.aoa_to_sheet([["tipo_documento", "numero_documento", "nombre_fiscal", "telefono", "email", "direccion", "contacto", "estado"], ...vis.map((p) => [p.tipo_documento, p.numero_documento, p.nombre_fiscal, p.telefono, p.email, p.direccion, p.contacto, p.estado].map((x) => String(x ?? "")))]);
    const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, ws, "Proveedores"); X.writeFile(wb, "proveedores.xlsx");
  };
  const importar = () => {
    const i = document.createElement("input"); i.type = "file"; i.accept = ".csv,.xlsx,.xls";
    i.onchange = async () => {
      if (!i.files?.length) return;
      let archivo: Blob = i.files[0]; const nombre = i.files[0].name;
      try {
        // El servidor recibe CSV: un Excel se convierte aquí (primera hoja).
        if (/\.xlsx?$/i.test(nombre)) {
          const X = (window as any).XLSX; // eslint-disable-line @typescript-eslint/no-explicit-any
          const wb = X.read(await archivo.arrayBuffer(), { type: "array" });
          archivo = new Blob([X.utils.sheet_to_csv(wb.Sheets[wb.SheetNames[0]], { rawNumbers: true })], { type: "text/csv" });
        }
        const fd = new FormData(); fd.append("archivo", archivo, "proveedores.csv");
        const r = await fetch("/api/proveedores/importar", { method: "POST", body: fd }).then((x) => x.json());
        alert(r.message || "Error al importar"); if (r.success) cargar();
      } catch { alert("Error al importar el archivo"); }
    };
    i.click();
  };
  const set = (k: keyof Prov) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  return (
    <div className="cz-wrap cz-proveedores" style={{ padding: 15, fontFamily: "'Segoe UI', Arial, sans-serif", display: "flex", flexDirection: "column", height: "100%" }}>
      <RespCompras />
      {b.aviso}
      <label style={{ color: "#555", fontSize: "0.9rem", marginBottom: 4 }}>Selecciona la columna que deseas buscar</label>
      <div className="cz-bar" style={{ display: "flex", gap: 8, marginBottom: 10, position: "relative" }}>
        <select value={colBus} onChange={(e) => setColBus(e.target.value as never)} style={{ ...box, minWidth: 140 }}>
          <option value="tipo_documento">Tipo Documento</option><option value="numero_documento">Número Documento</option><option value="nombre_fiscal">Nombre Fiscal</option><option value="telefono">Teléfono</option><option value="estado">Estado</option>
        </select>
        <input placeholder="Buscar" value={q} onChange={(e) => setQ(e.target.value)} style={{ ...box, flex: 1 }} />
        <button onClick={() => setMenu(!menu)} style={{ ...btn(P_), padding: "6px 12px" }}>&#9776;</button>
        {menu && (
          <div className="cz-menu" style={{ position: "absolute", right: 0, top: 36, background: "#fff", border: "1px solid #ddd", borderRadius: 6, boxShadow: "0 4px 16px rgba(0,0,0,.13)", zIndex: 100, minWidth: 190 }}>
            {([["importar", "Importar", importar], ["exportar", "Exportar", exportar]] as const).map(([k, t, fn]) => (
              <div key={k} onMouseEnter={() => setSub(k)} onMouseLeave={() => setSub(null)}>
                <div onClick={() => setSub(k)} style={{ padding: "9px 18px", cursor: "pointer", color: P_, display: "flex", justifyContent: "space-between" }}><span>{t}</span><span style={{ color: "#aaa" }}>▸</span></div>
                {sub === k && <div onClick={() => { setMenu(false); setSub(null); fn(); }} style={{ padding: "9px 32px", cursor: "pointer", background: "#f7f7f7" }}>Excel</div>}
                {sub === k && k === "exportar" && <div onClick={() => { setMenu(false); setSub(null); void exportarInforme("pdf", () => ({ titulo: "Proveedores", cabeceras: ["Tipo documento", "Número", "Nombre fiscal", "Teléfono", "Correo", "Dirección", "Estado"], filas: vis.map((p) => [p.tipo_documento, p.numero_documento, p.nombre_fiscal, p.telefono, p.email, p.direccion, p.estado || "ACTIVO"]) })); }} style={{ padding: "9px 32px", cursor: "pointer", background: "#f7f7f7" }}>PDF</div>}
              </div>
            ))}
            <div onClick={() => { setMenu(false); cargar(); }} style={{ padding: "9px 18px", cursor: "pointer", color: P_, display: "flex", justifyContent: "space-between" }}><span>Actualizar</span><span style={{ color: "#aaa", fontSize: "0.85rem" }}>F5</span></div>
          </div>
        )}
      </div>
      <Tabla cols={["TIPO DOCUMENTO", "NÚMERO DOCUMENTO", "NOMBRE FISCAL", "TELÉFONO", "ESTADO"]} rows={vis.map((p) => col.map((c) => p[c] || (c === "estado" ? "ACTIVO" : "")))} sel={sel} onRow={setSel} onDbl={(i) => abrir(vis[i])} />
      <div className="cz-bar" style={{ marginTop: 14, display: "flex", gap: 10 }}>
        <button onClick={() => abrir()} style={btn("#28a745")}>+ Agregar nuevo</button>
        <button onClick={() => { const p = vis[sel ?? -1]; p ? abrir(p) : alert("Selecciona un proveedor primero"); }} style={btn("#6c757d")}>✎ Editar</button>
        <button onClick={toggle} style={btn("#e67700")}>Activar/Inactivar</button>
      </div>
      {modal && (
        <div className="cz-modal-bg" style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.55)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <div className="cz-modal" style={{ background: "#fff", borderRadius: 14, width: "92vw", maxWidth: 600, maxHeight: "90vh", overflow: "hidden", display: "flex", flexDirection: "column" }}>
            <div style={{ background: "linear-gradient(135deg,#17a2b8,#138496)", padding: "18px 24px", display: "flex", justifyContent: "space-between", color: "#fff" }}>
              <h3 style={{ margin: 0, fontSize: 16 }}>{f.id ? "Editar Proveedor" : "Nuevo Proveedor"}</h3><span style={{ cursor: "pointer" }} onClick={() => setModal(false)}>✕</span>
            </div>
            <div style={{ padding: "20px 24px", overflowY: "auto" }}>
              <div className="cz-grid2" style={{ display: "flex", gap: 14, marginBottom: 18 }}>
                <div style={{ flex: 1 }}><label style={lbl}>Tipo Documento *</label><select style={fld} value={f.tipo_documento} onChange={set("tipo_documento")}><option>NIT</option><option>CI</option><option>CEX</option><option value="PAS">PASAPORTE</option>{f.tipo_documento === "PASAPORTE" && <option value="PASAPORTE">PASAPORTE</option>}{f.tipo_documento === "OD" && <option>OD</option>}</select></div>
                <div style={{ flex: 2 }}><label style={lbl}>Número Documento *</label><input maxLength={50} style={fld} value={f.numero_documento} onChange={set("numero_documento")} /></div>
              </div>
              <div style={{ marginBottom: 18 }}><label style={lbl}>Nombre Fiscal / Razón Social *</label><input maxLength={200} style={fld} value={f.nombre_fiscal} onChange={set("nombre_fiscal")} /></div>
              <div className="cz-grid2" style={{ display: "flex", gap: 14, marginBottom: 18 }}>
                <div style={{ flex: 1 }}><label style={lbl}>Teléfono</label><input maxLength={50} style={fld} value={f.telefono ?? ""} onChange={set("telefono")} /></div>
                <div style={{ flex: 1 }}><label style={lbl}>Email</label><input maxLength={150} type="email" style={fld} value={f.email ?? ""} onChange={set("email")} /></div>
              </div>
              <div style={{ marginBottom: 18 }}><label style={lbl}>Dirección</label><input maxLength={300} style={fld} value={f.direccion ?? ""} onChange={set("direccion")} /></div>
              <div className="cz-grid2" style={{ display: "flex", gap: 14 }}>
                <div style={{ flex: 1 }}><label style={lbl}>Persona de Contacto</label><input maxLength={200} style={fld} value={f.contacto ?? ""} onChange={set("contacto")} /></div>
                <div style={{ flex: 1 }}><label style={lbl}>Estado</label><select style={fld} value={f.estado} onChange={set("estado")}><option>ACTIVO</option><option>INACTIVO</option></select></div>
              </div>
            </div>
            <div style={{ padding: "16px 24px", borderTop: "1px solid #e9ecef", background: "#f8f9fa", display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button onClick={() => setModal(false)} style={btn("#6c757d")}>Cancelar</button><button onClick={guardar} style={btn("#27ae60")}>Guardar</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
const P_ = "var(--primary, #1a7f8e)";
