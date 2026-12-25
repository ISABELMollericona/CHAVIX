"use client";
// Port de content/productos.blade.php.
import { useState } from "react";
import ProductoEditarModal from "@/components/comunes/ProductoEditarModal";
import { api, btn, input, Modal, notificar, Pagina, Tabla, useApi, type Col } from "./ui";
import { exportarExcel, imprimirLista, MenuContextual, MenuOpciones } from "./util";

/* eslint-disable @typescript-eslint/no-explicit-any */
// [título, posición en la fila que devuelve /api/productos]
const COLUMNAS: [string, number][] = [["Código", 1], ["Nombre Comercial", 2], ["Nombre Genérico", 3], ["Forma Farmacéutica", 4], ["Concentración", 5], ["Laboratorio", 6], ["Acción Terapéutica", 7], ["Presentación", 8], ["Registro Sanitario", 9], ["Marca", 10], ["Categoría", 11], ["Sub Categoría", 12], ["Unidad Medida", 13], ["Código Barras", 14], ["Código Impuestos", 15], ["Producto Impuestos", 16], ["Código Actividad", 17], ["Precio Compra", 18], ["Margen Utilidad[%]", 19], ["Precio Venta", 20], ["Stock", 27], ["Mínimo Stock", 21], ["Máximo Stock", 22], ["Ctrl. Inventario", 23], ["Estado", 24], ["Fecha creación", 25], ["Fecha actualización", 26]];
const BUSCABLES = [1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12, 14];
const CLAVE = "productos_columnas_visibles_v3";
const VACIO = { marca: "", categoria: "", subcategoria: "", laboratorio: "", forma: "", receta: false, controlado: false };
const num = (v: any) => (v === null || v === undefined || v === "" ? "" : Number(v).toLocaleString("es-BO", { maximumFractionDigits: 2 }));

export default function Productos() {
  const [flt, setFlt] = useState(VACIO);
  const [aplicado, setAplicado] = useState(VACIO);
  const qs = new URLSearchParams(Object.entries({ marca: aplicado.marca, categoria: aplicado.categoria, subcategoria: aplicado.subcategoria, laboratorio: aplicado.laboratorio, forma: aplicado.forma,
    receta_medica: aplicado.receta ? "1" : "", medicamento_controlado: aplicado.controlado ? "1" : "" }).filter(([, v]) => v)).toString();
  const { datos, error, cargar } = useApi<any[][]>(`/api/productos?${qs}`, (j) => j.productosData, []);
  const marcas = useApi<any[]>("/api/catalogos/marca", (j) => j, []);
  const cats = useApi<any[]>("/api/catalogos/categoria", (j) => j, []);
  const subs = useApi<any[]>("/api/catalogos/subcategoria", (j) => j, []);
  const formas = useApi<any[]>("/api/catalogos/formafarmaceutica", (j) => j, []);
  const labs = useApi<any[]>("/api/catalogos/laboratorio", (j) => j, []);
  const [sel, setSel] = useState<number | null>(null);
  const [modal, setModal] = useState<{ id: number | null } | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number; id: number } | null>(null);
  const [columna, setColumna] = useState(-1);
  const [q, setQ] = useState(""); const [q2, setQ2] = useState("");
  const [panelCols, setPanelCols] = useState(false);
  const [visibles, setVisibles] = useState<string[]>(() => {
    try { const g = JSON.parse(localStorage.getItem(CLAVE) ?? "null"); if (Array.isArray(g) && g.length) return g; } catch { /* sin preferencia guardada */ }
    return COLUMNAS.map(([t]) => t);
  });
  const [sin, setSin] = useState<{ id: number; q: string } | null>(null);
  const codigos = useApi<any[]>(sin ? `/api/siat/productos-servicios?buscar=${encodeURIComponent(sin.q)}` : null, (j) => j.data, []);

  const contiene = (r: any[], t: string) => !t || (columna < 0 ? COLUMNAS.map(([, i]) => i) : [columna]).some((i) => String(r[i] ?? "").toLowerCase().includes(t.toLowerCase()));
  const filtrados = datos.filter((r) => contiene(r, q) && contiene(r, q2));
  const filas = filtrados.map((r) => ({ id: r[0] as number, r }));
  const cols: Col<{ id: number; r: any[] }>[] = COLUMNAS.filter(([t]) => visibles.includes(t)).map(([t, i]) => ({ titulo: t, w: i === 2 ? 350 : undefined, align: i >= 18 && i <= 20 ? "right" : undefined, ver: (x) => (i >= 18 && i <= 20 ? num(x.r[i]) : x.r[i]) }));
  const guardarCols = (c: string[]) => { setVisibles(c); try { localStorage.setItem(CLAVE, JSON.stringify(c)); } catch { /* solo afecta a la preferencia */ } };
  const nombres = (l: any[]) => [...new Set(l.map((o) => String(o.nombre)))].sort();
  const editar = (id: number | null) => (id ? setModal({ id }) : notificar("Selecciona primero un producto haciendo clic en una fila.", true));

  async function alternar() {
    if (!sel) return notificar("Seleccione un producto", true);
    try { const j = await api(`/api/productos/${sel}/toggle-estado`, "POST"); notificar(j.message ?? "Estado actualizado"); void cargar(); } catch (e) { notificar((e as Error).message, true); }
  }
  async function asignar(codigo: string) {
    try { await api("/api/siat/productos-servicios", "POST", { id_producto: sin!.id, codigo_producto_sin: codigo }); notificar("Código de impuestos asignado"); setSin(null); void cargar(); }
    catch (e) { notificar((e as Error).message, true); }
  }
  const exportar = () => exportarExcel([COLUMNAS.map(([t]) => t), ...filtrados.map((r) => COLUMNAS.map(([, i]) => r[i]))], "productos", "Productos");
  const pdf = () => { const c = [1, 2, 3, 4, 5, 6, 10, 18, 20]; imprimirLista("Productos", c.map((i) => COLUMNAS.find(([, k]) => k === i)![0]), filtrados.map((r) => c.map((i) => r[i]))); };

  const fsel = (k: "marca" | "categoria" | "subcategoria" | "laboratorio" | "forma", etiqueta: string, lista: any[]) => (
    <label style={{ fontSize: "0.85rem", color: "#555" }}>{etiqueta}<select style={{ ...input, width: 160, display: "block" }} value={flt[k]} onChange={(e) => setFlt({ ...flt, [k]: e.target.value })}><option value="">Todos</option>{nombres(lista.filter((x) => ["ACTIVO", "1"].includes(String(x.estado ?? "ACTIVO")))).map((n) => <option key={n}>{n}</option>)}</select></label>);

  return (
    <Pagina colFija>
      {error && <div style={{ color: "#c62828" }}>{error}</div>}
      <form onSubmit={(e) => { e.preventDefault(); if (JSON.stringify(flt) === JSON.stringify(aplicado)) void cargar(); else setAplicado(flt); }} style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "flex-end" }}>
        {fsel("marca", "Marca", marcas.datos)}{fsel("categoria", "Categoría", cats.datos)}{fsel("subcategoria", "Sub Categoría", subs.datos)}{fsel("laboratorio", "Laboratorio", labs.datos)}{fsel("forma", "Forma Farmacéutica", formas.datos)}
        <label><input type="checkbox" checked={flt.receta} onChange={(e) => setFlt({ ...flt, receta: e.target.checked })} /> Receta médica</label>
        <label><input type="checkbox" checked={flt.controlado} onChange={(e) => setFlt({ ...flt, controlado: e.target.checked })} /> Medicamento controlado</label>
        <button type="submit" style={btn("var(--primary, #0d6efd)")}>Buscar</button>
        <MenuOpciones opciones={[
          { texto: "Asignar código de impuestos", accion: () => (sel ? setSin({ id: sel, q: "" }) : notificar("Selecciona primero un producto.", true)) },
          { texto: "Exportar Excel (XLSX)", accion: exportar },
          { texto: "Exportar PDF", accion: pdf },
          { texto: "Otras actualizaciones", accion: () => notificar("Funcionalidad de \"Otras actualizaciones\" disponible próximamente.") },
          { texto: "Actualizar", accion: () => void cargar() },
        ]} />
      </form>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", position: "relative" }}>
        <span style={{ fontSize: "0.8rem", color: "#888" }}>Selecciona la columna que deseas buscar</span>
        <select value={columna} onChange={(e) => setColumna(Number(e.target.value))} style={{ ...input, width: 180 }}><option value={-1}>— Todos —</option>{COLUMNAS.filter(([, i]) => BUSCABLES.includes(i)).map(([t, i]) => <option key={t} value={i}>{t}</option>)}</select>
        <input placeholder="Buscar..." value={q} onChange={(e) => setQ(e.target.value)} style={{ ...input, flex: 1, width: "auto" }} />
        <input placeholder="Buscar otro..." value={q2} onChange={(e) => setQ2(e.target.value)} style={{ ...input, flex: 1, width: "auto" }} />
        <button type="button" style={btn("#6c757d")} title="Mostrar/ocultar columnas" onClick={() => setPanelCols(!panelCols)}>Columnas</button>
        {panelCols && <div style={{ position: "absolute", right: 0, top: "100%", zIndex: 900, background: "#fff", border: "1px solid #ddd", borderRadius: 6, boxShadow: "0 4px 16px rgba(0,0,0,.15)", padding: 12, maxHeight: 320, overflow: "auto", width: 240 }}>
          <div style={{ display: "flex", gap: 6, marginBottom: 8 }}><button type="button" onClick={() => guardarCols(COLUMNAS.map(([t]) => t))}>Todas</button><button type="button" onClick={() => guardarCols([COLUMNAS[1][0]])}>Mínimas</button><button type="button" onClick={() => setPanelCols(false)}>Cerrar</button></div>
          {COLUMNAS.map(([t]) => <label key={t} style={{ display: "block" }}><input type="checkbox" checked={visibles.includes(t)} onChange={(e) => guardarCols(e.target.checked ? [...visibles, t] : visibles.filter((v) => v !== t))} /> {t}</label>)}
        </div>}
      </div>
      <Tabla cols={cols} filas={filas} buscar={false} sel={sel} onSel={setSel} onDbl={(x) => editar(x.id)} onMenu={(x, mx, my) => setMenu({ id: x.id, x: mx, y: my })} />
      <div style={{ display: "flex", gap: 10 }}>
        <button style={btn("#28a745")} onClick={() => setModal({ id: null })}>+ Agregar nuevo</button>
        <button style={btn("var(--primary, #0d6efd)")} onClick={() => editar(sel)}>✎ Editar</button>
        <button style={btn("#e67700")} onClick={alternar}>Inactivar / Activar</button>
      </div>
      <MenuContextual en={menu} onCerrar={() => setMenu(null)} opciones={[
        { texto: "Editar Producto", accion: () => editar(menu!.id) },
        { texto: "Ver Detalles", accion: () => notificar("Funcionalidad de ver detalles próximamente disponible") },
      ]} />
      <ProductoEditarModal abierto={!!modal} nuevo={!modal?.id} productoId={modal?.id ?? null} puedeEditar onCerrar={() => setModal(null)} onGuardado={() => void cargar()} />
      {sin && <Modal titulo="Asignar código de impuestos" onClose={() => setSin(null)}>
        <input autoFocus placeholder="Buscar por nombre o código..." style={input} value={sin.q} onChange={(e) => setSin({ ...sin, q: e.target.value })} />
        {codigos.error && <div style={{ color: "#c62828", marginTop: 8 }}>{codigos.error}</div>}
        <div style={{ maxHeight: 320, overflow: "auto", marginTop: 8 }}>{codigos.datos.map((c, i) => <button key={i} type="button" onClick={() => void asignar(String(c.codigo_producto))} style={{ display: "block", width: "100%", textAlign: "left", background: "none", border: "none", borderBottom: "1px solid #eee", padding: 8, cursor: "pointer" }}>{c.codigo_producto} — {c.descripcion_producto}</button>)}</div>
      </Modal>}
    </Pagina>
  );
}
