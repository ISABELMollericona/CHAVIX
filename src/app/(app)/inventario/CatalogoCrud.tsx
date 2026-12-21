"use client";
import { useState } from "react";
import { api, btn, Campo, Estado, input, Modal, Pagina, Tabla, useApi, type Col } from "./ui";

type Item = { id: number; nombre: string; descripcion?: string; mostrarEnTienda?: boolean; estado?: string; abreviatura?: string; codigoSiat?: string; idCategoria?: number };
type Cfg = { tipo: string; titulo: string; singular: string; conDescripcion: boolean; conEstado: boolean; elimina?: boolean; abreviatura?: boolean; categoria?: boolean };

export default function CatalogoCrud({ cfg }: { cfg: Cfg }) {
  const { datos, error, cargar } = useApi<Item[]>(`/api/catalogos/${cfg.tipo}`, (j) => j, []);
  const cats = useApi<Item[]>(cfg.categoria ? "/api/catalogos/categoria" : null, (j) => j, []);
  const [sel, setSel] = useState<number | null>(null);
  const [form, setForm] = useState<Partial<Item> | null>(null);
  const [msg, setMsg] = useState("");

  const cols: Col<Item>[] = [{ titulo: "Nombre", ver: (r) => r.nombre }];
  if (cfg.categoria) cols.push({ titulo: "Categoría", ver: (r) => cats.datos.find((c) => c.id === r.idCategoria)?.nombre ?? "" });
  if (cfg.abreviatura) cols.push({ titulo: "Abreviatura", ver: (r) => r.abreviatura ?? "" });
  if (cfg.conDescripcion) cols.push({ titulo: "Descripción", ver: (r) => r.descripcion ?? "" }, { titulo: "Mostrar en tienda", align: "center", ver: (r) => (r.mostrarEnTienda ? "SI" : "NO") });
  if (cfg.conEstado) cols.push({ titulo: "Estado", align: "center", ver: (r) => <Estado e={r.estado} /> });

  async function guardar(e: React.FormEvent) {
    e.preventDefault(); if (!form) return;
    const body = { nombre: form.nombre, descripcion: form.descripcion, mostrar_en_tienda: form.mostrarEnTienda ? 1 : 0, estado: form.estado ?? "ACTIVO", abreviatura: form.abreviatura, id_categoria: form.idCategoria };
    try {
      const j = form.id ? await api(`/api/catalogos/${cfg.tipo}/${form.id}`, "PUT", body) : await api(`/api/catalogos/${cfg.tipo}`, "POST", body);
      setMsg(j.message); setForm(null); await cargar();
    } catch (er) { alert((er as Error).message); }
  }
  async function alternar() {
    if (!sel) return alert(`Seleccione ${cfg.singular}`);
    if (cfg.elimina && !confirm(`¿Eliminar ${cfg.singular}?`)) return;
    try { setMsg((await api(`/api/catalogos/${cfg.tipo}/${sel}`, "DELETE")).message); await cargar(); } catch (er) { alert((er as Error).message); }
  }
  const actual = datos.find((d) => d.id === sel);

  return (
    <Pagina>
      <h2 style={{ margin: 0, color: "var(--primary, #0d6efd)" }}>{cfg.titulo}</h2>
      {error && <div style={{ color: "#c62828" }}>{error}</div>}
      {msg && <div style={{ color: "#2e7d32" }}>{msg}</div>}
      <Tabla cols={cols} filas={datos} sel={sel} onSel={setSel} onDbl={(f) => setForm(f)} />
      <div style={{ display: "flex", gap: 10, paddingTop: 8 }}>
        <button style={btn("#28a745")} onClick={() => setForm({ estado: "ACTIVO", mostrarEnTienda: true })}>+ Agregar nuevo</button>
        <button style={btn("#6c757d")} onClick={() => (actual ? setForm(actual) : alert(`Seleccione ${cfg.singular}`))}>✎ Editar</button>
        <button style={btn("#e67700")} onClick={alternar}>{cfg.elimina ? "Eliminar" : "Activar/Desactivar"}</button>
      </div>
      {form && (
        <Modal titulo={form.id ? `Editar ${cfg.singular}` : `${cfg.singular.startsWith("el ") ? "Nuevo" : "Nueva"} ${cfg.singular.replace(/^(el|la) /, "")}`} onClose={() => setForm(null)}>
          <form onSubmit={guardar}>
            {cfg.categoria && <Campo label="Categoría" req><select style={input} required value={form.idCategoria ?? ""} onChange={(e) => setForm({ ...form, idCategoria: Number(e.target.value) })}><option value="">-- Seleccionar --</option>{cats.datos.filter((c) => c.estado === "ACTIVO" || c.id === form.idCategoria).map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}</select></Campo>}
            <Campo label="Nombre" req><input style={input} required value={form.nombre ?? ""} onChange={(e) => setForm({ ...form, nombre: e.target.value })} /></Campo>
            {cfg.abreviatura && <Campo label="Abreviatura"><input style={input} maxLength={10} value={form.abreviatura ?? ""} onChange={(e) => setForm({ ...form, abreviatura: e.target.value })} /></Campo>}
            {cfg.conDescripcion && <>
              <Campo label="Descripción"><input style={input} value={form.descripcion ?? ""} onChange={(e) => setForm({ ...form, descripcion: e.target.value })} /></Campo>
              <Campo label="Mostrar en tienda" req><select style={input} value={form.mostrarEnTienda ? "1" : "0"} onChange={(e) => setForm({ ...form, mostrarEnTienda: e.target.value === "1" })}><option value="0">NO</option><option value="1">SI</option></select></Campo>
            </>}
            {cfg.conEstado && <Campo label="Estado"><select style={input} value={["ACTIVO", "1"].includes(String(form.estado)) ? "ACTIVO" : "INACTIVO"} onChange={(e) => setForm({ ...form, estado: e.target.value })}><option>ACTIVO</option><option>INACTIVO</option></select></Campo>}
            <div style={{ textAlign: "right", marginTop: 18 }}>
              <button type="button" onClick={() => setForm(null)} style={{ padding: "8px 20px", border: "1px solid #ccc", background: "#f5f5f5", borderRadius: 5, cursor: "pointer", marginRight: 8 }}>Cancelar</button>
              <button type="submit" style={{ ...btn("var(--primary, #0d6efd)"), padding: "8px 24px" }}>Guardar</button>
            </div>
          </form>
        </Modal>
      )}
    </Pagina>
  );
}
