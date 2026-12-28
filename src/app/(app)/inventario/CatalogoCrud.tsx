"use client";
import { useEffect, useRef, useState } from "react";
import { api, btn, Campo, Estado, input, Modal, Pagina, Tabla, useApi, type Col } from "./ui";
import { exportarExcel, imprimirLista, MenuOpciones } from "./util";

type Item = { id: number; nombre: string; descripcion?: string; mostrarEnTienda?: boolean; estado?: string; abreviatura?: string; codigoSiat?: string; idCategoria?: number };
type Cfg = { tipo: string; titulo: string; singular: string; conDescripcion: boolean; conEstado: boolean; abreviatura?: boolean; categoria?: boolean; soloLectura?: boolean };

export default function CatalogoCrud({ cfg }: { cfg: Cfg }) {
  const { datos, error, cargar } = useApi<Item[]>(`/api/catalogos/${cfg.tipo}`, (j) => j, []);
  const cats = useApi<Item[]>(cfg.categoria ? "/api/catalogos/categoria" : null, (j) => j, []);
  // Marca de ruta para CSS móvil por catálogo (no afecta estilos de escritorio).
  useEffect(() => { document.body.dataset.catalogo = cfg.tipo; return () => { delete document.body.dataset.catalogo; }; }, [cfg.tipo]);
  const [sel, setSel] = useState<number | null>(null);
  const [form, setForm] = useState<Partial<Item> | null>(null);
  const [msg, setMsg] = useState("");
  const [fCat, setFCat] = useState(""); const [filtroCat, setFiltroCat] = useState(0);

  const cols: Col<Item>[] = cfg.soloLectura ? [{ titulo: "Código SIAT", align: "center", ver: (r) => r.codigoSiat ?? "" }, { titulo: "Descripción", ver: (r) => r.nombre }] : [{ titulo: "Nombre", w: 260, ver: (r) => r.nombre }];
  if (cfg.categoria) cols.push({ titulo: "Categoría", ver: (r) => cats.datos.find((c) => c.id === r.idCategoria)?.nombre ?? "" });
  if (cfg.abreviatura) cols.push({ titulo: "Abreviatura", ver: (r) => r.abreviatura ?? "" });
  if (cfg.conDescripcion) cols.push({ titulo: "Descripción", w: 280, ver: (r) => r.descripcion ?? "" },{ titulo: "Mostrar en tienda", align: "center", ver: (r) => (r.mostrarEnTienda ? "SI" : "NO") });
  if (cfg.conEstado) cols.push({ titulo: "Estado", align: "center", ver: (r) => <Estado e={r.estado} /> });

  // Evita enviar dos veces: el doble clic daba "Ya existe" tras crear, o activaba y volvía a inactivar.
  const ocupado = useRef(false);
  const [enviando, setEnviando] = useState(false);
  async function unaVez(accion: () => Promise<void>) {
    if (ocupado.current) return;
    ocupado.current = true; setEnviando(true);
    try { await accion(); } catch (er) { alert((er as Error).message); } finally { ocupado.current = false; setEnviando(false); }
  }

  async function guardar(e: React.FormEvent) {
    e.preventDefault(); if (!form) return;
    const body = { nombre: form.nombre, descripcion: form.descripcion, mostrar_en_tienda: form.mostrarEnTienda ? 1 : 0, estado: form.estado ?? "ACTIVO", abreviatura: form.abreviatura, id_categoria: form.idCategoria };
    await unaVez(async () => {
      const j = form.id ? await api(`/api/catalogos/${cfg.tipo}/${form.id}`, "PUT", body) : await api(`/api/catalogos/${cfg.tipo}`, "POST", body);
      setMsg(j.message); setForm(null); await cargar();
    });
  }
  async function alternar() {
    if (!sel) return alert(`Seleccione ${cfg.singular}`);
    await unaVez(async () => { setMsg((await api(`/api/catalogos/${cfg.tipo}/${sel}`, "PATCH")).message); await cargar(); });
  }
  const filas = filtroCat ? datos.filter((d) => d.idCategoria === filtroCat) : datos;
  const actual = filas.find((d) => d.id === sel);
  const visibles = useRef<Item[]>([]);
  const tabla = () => [cols.map((c) => c.titulo), ...visibles.current.map((r) => [
    ...(cfg.soloLectura ? [r.codigoSiat ?? ""] : []), r.nombre, ...(cfg.categoria ? [cats.datos.find((c) => c.id === r.idCategoria)?.nombre ?? ""] : []), ...(cfg.abreviatura ? [r.abreviatura ?? ""] : []),
    ...(cfg.conDescripcion ? [r.descripcion ?? "", r.mostrarEnTienda ? "SI" : "NO"] : []), ...(cfg.conEstado ? [["ACTIVO", "1"].includes(String(r.estado)) ? "ACTIVO" : "INACTIVO"] : []),
  ])];
  const exportar = () => exportarExcel(tabla(), cfg.tipo, cfg.titulo.slice(0, 31));
  const pdf = () => { const [cab, ...f] = tabla(); imprimirLista(cfg.titulo, cab as string[], f); };

  return (
    <Pagina>
      <h2 style={{ margin: 0, color: "var(--primary, #0d6efd)" }}>{cfg.titulo}</h2>
      {error && <div style={{ color: "#c62828" }}>{error}</div>}
      {msg && <div style={{ color: "#2e7d32" }}>{msg}</div>}
      {cfg.categoria && <div style={{ display: "flex", gap: 8, alignItems: "flex-end" }}>
        <label style={{ fontSize: "0.9rem", color: "#555" }}>Categoría:<select style={{ ...input, width: 240, display: "block" }} value={fCat} onChange={(e) => setFCat(e.target.value)}><option value="">Todas</option>{cats.datos.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}</select></label>
        <button type="button" style={btn("var(--primary, #0d6efd)")} onClick={() => { setFiltroCat(Number(fCat)); setSel(null); }}>Filtrar</button>
      </div>}
      <Tabla visibles={visibles} cols={cols} filas={filas} sel={sel} onSel={setSel} onDbl={(f) => !cfg.soloLectura && setForm(f)}
        extra={<MenuOpciones opciones={[{ texto: "Exportar Excel", accion: exportar }, { texto: "Exportar PDF", accion: pdf }, { texto: "Actualizar", accion: () => void cargar() }]} />} />
      {!cfg.soloLectura && <div style={{ display: "flex", gap: 10, paddingTop: 8 }}>
        <button style={btn("#28a745")} onClick={() => setForm({ estado: "ACTIVO", mostrarEnTienda: true })}>+ Agregar nuevo</button>
        <button style={btn("#6c757d")} onClick={() => (actual ? setForm(actual) : alert(`Seleccione ${cfg.singular}`))}>✎ Editar</button>
        <button style={btn("#e67700")} disabled={enviando} onClick={alternar}>Activar/Inactivar</button>
      </div>}
      {form && (
        <Modal titulo={form.id ? `Editar ${cfg.singular}` : `${cfg.singular.startsWith("el ") ? "Nuevo" : "Nueva"} ${cfg.singular.replace(/^(el|la) /, "")}`} onClose={() => setForm(null)}>
          <form onSubmit={guardar}>
            {cfg.categoria && <Campo label="Categoría" req><select style={input} required value={form.idCategoria ?? ""} onChange={(e) => setForm({ ...form, idCategoria: Number(e.target.value) })}><option value="">-- Seleccionar --</option>{cats.datos.filter((c) => c.estado === "ACTIVO" || c.id === form.idCategoria).map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}</select></Campo>}
            <Campo label="Nombre" req><input style={input} required maxLength={100} value={form.nombre ?? ""} onChange={(e) => setForm({ ...form, nombre: e.target.value })} /></Campo>
            {cfg.abreviatura && <Campo label="Abreviatura"><input style={input} maxLength={10} value={form.abreviatura ?? ""} onChange={(e) => setForm({ ...form, abreviatura: e.target.value })} /></Campo>}
            {cfg.conDescripcion && <>
              <Campo label="Descripción"><input style={input} maxLength={255} value={form.descripcion ?? ""} onChange={(e) => setForm({ ...form, descripcion: e.target.value })} /></Campo>
              <Campo label="Mostrar en tienda" req><select style={input} value={form.mostrarEnTienda ? "1" : "0"} onChange={(e) => setForm({ ...form, mostrarEnTienda: e.target.value === "1" })}><option value="0">NO</option><option value="1">SI</option></select></Campo>
            </>}
            {cfg.conEstado && <Campo label="Estado"><select style={input} value={["ACTIVO", "1"].includes(String(form.estado ?? "ACTIVO")) ? "ACTIVO" : "INACTIVO"} onChange={(e) => setForm({ ...form, estado: e.target.value })}><option>ACTIVO</option><option>INACTIVO</option></select></Campo>}
            <div style={{ textAlign: "right", marginTop: 18 }}>
              <button type="button" onClick={() => setForm(null)} style={{ padding: "8px 20px", border: "1px solid #ccc", background: "#f5f5f5", borderRadius: 5, cursor: "pointer", marginRight: 8 }}>Cancelar</button>
              <button type="submit" disabled={enviando} style={{ ...btn("var(--primary, #0d6efd)"), padding: "8px 24px" }}>{enviando ? "Guardando…" : "Guardar"}</button>
            </div>
          </form>
        </Modal>
      )}
    </Pagina>
  );
}
