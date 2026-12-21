"use client";
import { useState } from "react";
import { api, btn, Campo, Estado, input, Modal, notificar, Pagina, Tabla, useApi, type Col } from "./ui";

/* eslint-disable @typescript-eslint/no-explicit-any */
const T = ({ children }: { children: React.ReactNode }) => <h2 style={{ margin: 0, color: "var(--primary, #0d6efd)" }}>{children}</h2>;
const aviso = async (f: () => Promise<any>, ok?: () => void) => { try { const j = await f(); notificar(j.message ?? j.mensaje ?? "Listo"); ok?.(); } catch (e) { notificar((e as Error).message, true); } };

/** Diálogo de captura (reemplaza prompt(): es no bloqueante y se puede operar desde la interfaz). */
type Dato = { k: string; label: string; tipo?: "text" | "number" | "select"; opciones?: string[]; def?: string; req?: boolean };
type Dlg = { titulo: string; campos: Dato[]; ok: (v: Record<string, string>) => Promise<any> };
function Dialogo({ dlg, onClose, onHecho }: { dlg: Dlg; onClose: () => void; onHecho: () => void }) {
  const [v, setV] = useState<Record<string, string>>(() => Object.fromEntries(dlg.campos.map((c) => [c.k, c.def ?? ""])));
  const [env, setEnv] = useState(false);
  async function enviar(e: React.FormEvent) {
    e.preventDefault(); if (env) return; setEnv(true);
    try { const j = await dlg.ok(v); notificar(j.message ?? j.mensaje ?? "Listo"); onClose(); onHecho(); } catch (er) { notificar((er as Error).message, true); setEnv(false); }
  }
  return (
    <Modal titulo={dlg.titulo} onClose={onClose}>
      <form onSubmit={enviar}>
        {dlg.campos.map((c) => <Campo key={c.k} label={c.label} req={c.req}>
          {c.tipo === "select" ? <select style={input} value={v[c.k]} onChange={(e) => setV({ ...v, [c.k]: e.target.value })}>{c.opciones!.map((o) => <option key={o}>{o}</option>)}</select>
            : <input type={c.tipo ?? "text"} style={input} required={c.req} value={v[c.k]} onChange={(e) => setV({ ...v, [c.k]: e.target.value })} />}
        </Campo>)}
        <div style={{ textAlign: "right" }}><button type="button" onClick={onClose} style={{ padding: "8px 20px", marginRight: 8 }}>Cancelar</button><button type="submit" disabled={env} style={{ ...btn("var(--primary, #0d6efd)"), opacity: env ? 0.6 : 1 }}>{env ? "Guardando…" : "Aceptar"}</button></div>
      </form>
    </Modal>
  );
}
const num = (v: any) => (v === null || v === undefined || v === "" ? "" : Number(v).toLocaleString("es-BO", { maximumFractionDigits: 2 }));

// ── Productos ────────────────────────────────────────────────────────────────
const COLS_PROD = ["Código", "Nombre Comercial", "Nombre Genérico", "Forma Farmacéutica", "Concentración", "Laboratorio", "Acción Terapéutica", "Presentación", "Registro Sanitario", "Marca", "Categoría", "Sub Categoría", "Unidad Medida", "Código Barras", "Código Impuestos", "Producto Impuestos", "Código Actividad", "Precio Compra", "Margen Utilidad[%]", "Precio Venta", "Mínimo Stock", "Máximo Stock", "Ctrl. Inventario", "Estado", "Fecha creación", "Fecha actualización", "Stock"];
export function Productos() {
  const [buscar, setBuscar] = useState("");
  const [flt, setFlt] = useState({ marca: "", categoria: "", laboratorio: "", forma: "", receta: false, controlado: false });
  const qs = `buscar=${encodeURIComponent(buscar)}&marca=${encodeURIComponent(flt.marca)}&categoria=${encodeURIComponent(flt.categoria)}&laboratorio=${encodeURIComponent(flt.laboratorio)}&forma=${encodeURIComponent(flt.forma)}${flt.receta ? "&receta_medica=1" : ""}${flt.controlado ? "&medicamento_controlado=1" : ""}`;
  const { datos, error, cargar } = useApi<any[][]>(`/api/productos?${qs}`, (j) => j.productosData, []);
  const marcas = useApi<any[]>("/api/catalogos/marca", (j) => j, []);
  const cats = useApi<any[]>("/api/catalogos/categoria", (j) => j, []);
  const formas = useApi<any[]>("/api/catalogos/formafarmaceutica", (j) => j, []);
  const labs = useApi<any[]>("/api/catalogos/laboratorio", (j) => j, []);
  const unis = useApi<any[]>("/api/catalogos/unidadmedida", (j) => j, []);
  const [cat, setCat] = useState("");
  const subs = useApi<any[]>(cat ? `/api/subcategorias?categoria_id=${cat}&solo_activas=1` : null, (j) => j, []);
  const [sel, setSel] = useState<number | null>(null);
  const [f, setF] = useState<any | null>(null);
  const [tab, setTab] = useState(0);
  const [msg, setMsg] = useState<{ t: string; ok: boolean } | null>(null);
  const [errForm, setErrForm] = useState("");
  const [guardando, setGuardando] = useState(false);

  const filas = datos.map((r) => ({ id: r[0] as number, r }));
  const cols: Col<{ id: number; r: any[] }>[] = COLS_PROD.map((t, i) => ({ titulo: t, ver: (x) => (i >= 17 && i <= 19 ? num(x.r[i + 1]) : x.r[i + 1]) }));
  const nombres = (l: any[], act = true) => [...new Set(l.filter((o) => !act || ["ACTIVO", "1", undefined].includes(o.estado)).map((o) => String(o.nombre)))].sort();
  const aviso2 = (t: string, ok = true) => { setMsg({ t, ok }); setTimeout(() => setMsg(null), 6000); };

  async function abrir(id?: number) {
    setTab(0); setErrForm("");
    if (!id) return setF({ Control_inventario: true, estado: "ACTIVO" });
    try {
      const d = await api(`/api/productos/${id}`);
      setF({ id, codigo: d.codigo, Nombre_comercial: d.nombreComercial, Nombre_generico: d.nombreGenerico, Concentracion: d.concentracion, Presentacion: d.presentacion,
        Cod_barrras: d.codBarras, registro_sanitario: d.registroSanitario, Precio_compra: d.precioCompra, Precio_venta: d.precioVenta, Margen_utilidad: d.margenUtilidad,
        Cantidad_minima_inventario: d.cantMinInventario, Cantidad_maxima_inventario: d.cantMaxInventario, id_marca: d.idMarca ?? "", id_laboratorio: d.idLaboratorio ?? "",
        id_forma_farmaceutica: d.idFormaFarmaceutica ?? "", id_unidad_medida: d.idUnidadMedida ?? "", id_subcategoria: d.idSubcategoria ?? "",
        Control_inventario: d.controlInventario, Receta_medica: d.recetaMedica, Medicamento_controlado: d.medicamentoControlado, mostrar_en_tienda: d.mostrarEnTienda });
    } catch (e) { aviso2((e as Error).message, false); }
  }
  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    if (guardando) return;
    setGuardando(true); setErrForm("");
    try {
      const j = await (f.id ? api(`/api/productos/${f.id}`, "PUT", f) : api("/api/productos", "POST", f));
      aviso2(j.message ?? (f.id ? "Producto actualizado correctamente" : "Producto creado correctamente"));
      setF(null); void cargar();
    } catch (er) { setErrForm((er as Error).message); }
    finally { setGuardando(false); }
  }
  async function alternar() {
    if (!sel) return aviso2("Seleccione un producto", false);
    try { const j = await api(`/api/productos/${sel}/toggle-estado`, "POST"); aviso2(j.message ?? "Estado actualizado"); void cargar(); } catch (er) { aviso2((er as Error).message, false); }
  }
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value });
  const redondeo = (n: number) => (Number.isFinite(n) ? String(Math.round(n * 100) / 100) : "");
  // Precio de venta = compra × (1 + margen/100); si se edita la venta se recalcula el margen.
  const precio = (k: "Precio_compra" | "Margen_utilidad" | "Precio_venta") => (e: any) => {
    const v = e.target.value; const n = { ...f, [k]: v };
    const c = parseFloat(n.Precio_compra), m = parseFloat(n.Margen_utilidad), p = parseFloat(n.Precio_venta);
    if (k !== "Precio_venta" && c >= 0 && Number.isFinite(m)) n.Precio_venta = redondeo(c * (1 + m / 100));
    else if (k === "Precio_venta" && c > 0 && Number.isFinite(p)) n.Margen_utilidad = redondeo((p / c - 1) * 100);
    setF(n);
  };
  const sel_ = (k: string, lista: any[], etiqueta: string) => <Campo label={etiqueta}><select style={input} value={f[k] ?? ""} onChange={set(k)}><option value="">--</option>{lista.map((o) => <option key={o.id} value={o.id}>{o.nombre}</option>)}</select></Campo>;
  const txt = (k: string, etiqueta: string, req?: boolean, tipo = "text") => <Campo label={etiqueta} req={req}><input type={tipo} style={input} required={req} value={f[k] ?? ""} onChange={set(k)} /></Campo>;
  const fsel = (k: "marca" | "categoria" | "laboratorio" | "forma", etiqueta: string, lista: any[]) => (
    <label style={{ fontSize: "0.85rem", color: "#555" }}>{etiqueta}<select style={{ ...input, width: 150, display: "block" }} value={flt[k]} onChange={(e) => setFlt({ ...flt, [k]: e.target.value })}><option value="">Todos</option>{nombres(lista).map((n) => <option key={n}>{n}</option>)}</select></label>);
  const tabBtn = (i: number, t: string) => <button type="button" key={i} onClick={() => setTab(i)} style={{ padding: "8px 14px", border: "none", borderBottom: tab === i ? "3px solid var(--primary, #0d6efd)" : "3px solid transparent", background: "none", cursor: "pointer", fontWeight: 600, color: tab === i ? "var(--primary, #0d6efd)" : "#555" }}>{t}</button>;

  return (
    <Pagina colFija>
      <T>Productos</T>
      {error && <div style={{ color: "#c62828" }}>{error}</div>}
      {msg && <div role="status" style={{ color: msg.ok ? "#2e7d32" : "#c62828", fontWeight: 600 }}>{msg.t}</div>}
      <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "flex-end" }}>
        {fsel("marca", "Marca", marcas.datos)}{fsel("categoria", "Categoría", cats.datos)}{fsel("laboratorio", "Laboratorio", labs.datos)}{fsel("forma", "Forma farmacéutica", formas.datos)}
        <label><input type="checkbox" checked={flt.receta} onChange={(e) => setFlt({ ...flt, receta: e.target.checked })} /> Receta médica</label>
        <label><input type="checkbox" checked={flt.controlado} onChange={(e) => setFlt({ ...flt, controlado: e.target.checked })} /> Medicamento controlado</label>
        <button type="button" style={btn("#6c757d")} onClick={() => setFlt({ marca: "", categoria: "", laboratorio: "", forma: "", receta: false, controlado: false })}>Limpiar filtros</button>
      </div>
      <Tabla cols={cols} filas={filas} sel={sel} onSel={setSel} onDbl={(x) => abrir(x.id)}
        extra={<input placeholder="Buscar en servidor…" style={{ ...input, width: 220 }} onKeyDown={(e) => e.key === "Enter" && setBuscar((e.target as HTMLInputElement).value)} />} />
      <div style={{ display: "flex", gap: 10 }}>
        <button style={btn("#28a745")} onClick={() => abrir()}>+ Agregar nuevo</button>
        <button style={btn("#6c757d")} onClick={() => (sel ? abrir(sel) : aviso2("Seleccione un producto", false))}>✎ Editar</button>
        <button style={btn("#e67700")} onClick={alternar}>Activar/Desactivar</button>
      </div>
      {f && (
        <Modal titulo={f.id ? "Editar producto" : "Nuevo producto"} onClose={() => setF(null)}>
          <form onSubmit={guardar}>
            <div style={{ display: "flex", borderBottom: "1px solid #ddd", marginBottom: 14 }}>{["Información General", "Precios y Costos", "Reglas y Parámetros"].map((t, i) => tabBtn(i, t))}</div>
            <div style={{ display: tab === 0 ? "block" : "none" }}>
              {txt("codigo", "Código", true)}{txt("Nombre_comercial", "Nombre comercial", true)}{txt("Nombre_generico", "Nombre genérico")}
              {sel_("id_forma_farmaceutica", formas.datos, "Forma farmacéutica")}{txt("Concentracion", "Concentración")}{txt("Presentacion", "Presentación")}
              {sel_("id_marca", marcas.datos.filter((m) => ["ACTIVO", "1"].includes(m.estado)), "Marca")}{sel_("id_laboratorio", labs.datos, "Laboratorio")}
              <Campo label="Categoría"><select style={input} value={cat} onChange={(e) => setCat(e.target.value)}><option value="">--</option>{cats.datos.filter((c) => c.estado === "ACTIVO").map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}</select></Campo>
              {sel_("id_subcategoria", subs.datos, "Subcategoría")}{sel_("id_unidad_medida", unis.datos, "Unidad de medida")}
              {txt("Cod_barrras", "Código de barras")}{txt("registro_sanitario", "Registro sanitario")}
            </div>
            <div style={{ display: tab === 1 ? "block" : "none" }}>
              <Campo label="Precio compra"><input type="number" step="0.01" min="0" style={input} value={f.Precio_compra ?? ""} onChange={precio("Precio_compra")} /></Campo>
              <Campo label="Margen utilidad [%]"><input type="number" step="0.01" style={input} value={f.Margen_utilidad ?? ""} onChange={precio("Margen_utilidad")} /></Campo>
              <Campo label="Precio venta"><input type="number" step="0.01" min="0" style={input} value={f.Precio_venta ?? ""} onChange={precio("Precio_venta")} /></Campo>
            </div>
            <div style={{ display: tab === 2 ? "block" : "none" }}>
              {txt("Cantidad_minima_inventario", "Stock mínimo", false, "number")}{txt("Cantidad_maxima_inventario", "Stock máximo", false, "number")}
              {([["Control_inventario", "Control de inventario"], ["Receta_medica", "Receta médica"], ["Medicamento_controlado", "Medicamento controlado"], ["mostrar_en_tienda", "Mostrar en tienda"]] as const).map(([k, l]) =>
                <label key={k} style={{ display: "block", marginBottom: 6 }}><input type="checkbox" checked={!!f[k]} onChange={set(k)} /> {l}</label>)}
            </div>
            {errForm && <div role="alert" style={{ color: "#c62828", whiteSpace: "pre-line", marginTop: 10, fontWeight: 600 }}>{errForm}</div>}
            <div style={{ textAlign: "right", marginTop: 18 }}><button type="button" onClick={() => setF(null)} style={{ padding: "8px 20px", marginRight: 8 }}>Cancelar</button><button type="submit" disabled={guardando} style={btn("var(--primary, #0d6efd)")}>{guardando ? "Guardando…" : "Guardar"}</button></div>
          </form>
        </Modal>
      )}
    </Pagina>
  );
}

// ── Lotes ────────────────────────────────────────────────────────────────────
export function Lotes() {
  const [estado, setEstado] = useState("");
  const { datos, error, cargar } = useApi<any[]>(`/api/lotes?estado=${estado}`, (j) => j.data, []);
  const al = useApi<any>("/api/lotes/alertas", (j) => j, {});
  const [sel, setSel] = useState<number | null>(null);
  const cols: Col<any>[] = [
    { titulo: "Producto", ver: (l) => l.producto?.Nombre_comercial }, { titulo: "Lote", ver: (l) => l.numero_lote }, { titulo: "Vencimiento", ver: (l) => l.fecha_vencimiento },
    { titulo: "Días", ver: (l) => l.dias_para_vencer, align: "right" }, { titulo: "Recibida", ver: (l) => l.cantidad_recibida, align: "right" },
    { titulo: "Actual", ver: (l) => l.cantidad_actual, align: "right" }, { titulo: "Costo", ver: (l) => num(l.costo_unitario), align: "right" }, { titulo: "Estado", ver: (l) => <Estado e={l.estado} /> },
  ];
  const [dlg, setDlg] = useState<Dlg | null>(null);
  const elegido = () => { const l = datos.find((x) => x.id === sel); return l ? `: ${l.producto?.Nombre_comercial} · ${l.numero_lote}` : ""; };
  const ajustar = () => {
    if (!sel) return notificar("Seleccione un lote", true);
    setDlg({ titulo: "Ajustar cantidad del lote" + elegido(), campos: [
      { k: "tipo", label: "Tipo", tipo: "select", opciones: ["AJUSTE", "VENTA", "DEVOLUCION"], def: "AJUSTE" },
      { k: "cantidad", label: "Cantidad", tipo: "number", req: true },
      { k: "motivo", label: "Motivo (mín. 5 caracteres)", req: true }],
      ok: (v) => api(`/api/lotes/${sel}/cantidad`, "PUT", { tipo: v.tipo, cantidad: Number(v.cantidad), motivo: v.motivo }) });
  };
  const descartar = () => {
    if (!sel) return notificar("Seleccione un lote", true);
    setDlg({ titulo: "Descartar lote" + elegido(), campos: [{ k: "motivo", label: "Motivo del descarte", req: true }], ok: (v) => api(`/api/lotes/${sel}/descartar`, "PUT", { motivo: v.motivo }) });
  };
  return (
    <Pagina>
      <T>Lotes de medicamentos</T>
      <div style={{ display: "flex", gap: 20 }}>
        <span style={{ color: "#c62828" }}>Vencidos: {al.datos.vencidos ?? 0}</span><span style={{ color: "#e67700" }}>Críticos (≤7d): {al.datos.criticos ?? 0}</span><span>Próximos (≤30d): {al.datos.proximosVencer ?? 0}</span>
        <select value={estado} onChange={(e) => setEstado(e.target.value)} style={{ ...input, width: 180 }}><option value="">Todos los estados</option>{["ACTIVO", "PARCIAL", "AGOTADO", "VENCIDO", "DESCARTADO"].map((s) => <option key={s}>{s}</option>)}</select>
      </div>
      {error && <div style={{ color: "#c62828" }}>{error}</div>}
      <Tabla cols={cols} filas={datos} sel={sel} onSel={setSel} />
      <div style={{ display: "flex", gap: 10 }}><button style={btn("#6c757d")} onClick={ajustar}>Ajustar cantidad</button><button style={btn("#c62828")} onClick={descartar}>Descartar lote</button><a style={{ ...btn("#2e7d32"), textDecoration: "none" }} href="/api/lotes/export/csv" download>Exportar CSV</a></div>
      {dlg && <Dialogo dlg={dlg} onClose={() => setDlg(null)} onHecho={() => { void cargar(); void al.cargar(); }} />}
    </Pagina>
  );
}

// ── Movimientos (listado + ingreso/salida) ───────────────────────────────────
export function Movimientos({ tipo }: { tipo?: "INGRESO" | "SALIDA" }) {
  const [t, setT] = useState(tipo ?? "");
  const [desde, setDesde] = useState(""); const [hasta, setHasta] = useState("");
  const { datos, error, cargar } = useApi<any[]>(`/api/movimientos-inventario?tipo=${t}&fecha_inicio=${desde}&fecha_fin=${hasta}`, (j) => j.data, []);
  const st = useApi<any>("/api/movimientos-inventario/estadisticas", (j) => j, {});
  const [f, setF] = useState<any | null>(null);
  const [enviando, setEnviando] = useState(false);
  const prods = useApi<any[]>(f ? `/api/productos/busqueda?q=${encodeURIComponent(f.q ?? "")}` : null, (j) => j.data, []);
  const lotes = useApi<any[]>(f?.id_producto && tipo === "SALIDA" ? `/api/lotes-disponibles/${f.id_producto}` : null, (j) => j.data, []);
  const cols: Col<any>[] = [
    { titulo: "Fecha", ver: (m) => String(m.created_at).slice(0, 16) }, { titulo: "Tipo", ver: (m) => m.tipo }, { titulo: "Motivo", ver: (m) => m.motivo },
    { titulo: "Producto", ver: (m) => m.producto?.Nombre_comercial }, { titulo: "Lote", ver: (m) => m.numero_lote ?? "SIN LOTE" }, { titulo: "Cantidad", ver: (m) => m.cantidad, align: "right" },
    { titulo: "Stock ant.", ver: (m) => m.stock_anterior, align: "right" }, { titulo: "Stock post.", ver: (m) => m.stock_posterior, align: "right" },
    { titulo: "Documento", ver: (m) => m.documento_referencia }, { titulo: "Usuario", ver: (m) => [m.usuario?.nombre, m.usuario?.apellidos].filter(Boolean).join(" ") },
  ];
  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    if (enviando) return; // bloquea el doble envío (doble clic / Enter repetido)
    setEnviando(true);
    try { await guardarMov(); } finally { setEnviando(false); }
  }
  async function guardarMov() {
    const base = { id_producto: Number(f.id_producto), cantidad: Number(f.cantidad), motivo: f.motivo, documento_referencia: f.documento_referencia, observacion: f.observacion };
    await aviso(() => tipo === "INGRESO"
      ? api("/api/movimientos-inventario/ingreso", "POST", { ...base, numero_lote: f.numero_lote || undefined, fecha_vencimiento: f.fecha_vencimiento || undefined, fecha_fabricacion: f.fecha_fabricacion || undefined, costo_unitario: f.costo_unitario || undefined })
      : api("/api/movimientos-inventario/salida", "POST", { ...base, id_lote: f.id_lote || undefined, sin_lote: f.id_lote === "SIN" ? true : undefined, documento_autorizacion: f.documento_autorizacion }),
      () => { setF(null); void cargar(); });
  }
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  const motivos = tipo === "INGRESO" ? ["ajuste", "devolucion_proveedor", "donacion", "merma"] : ["venta", "descarte", "donacion", "ajuste", "merma"];
  return (
    <Pagina>
      <T>{tipo === "INGRESO" ? "Ingresos de inventario" : tipo === "SALIDA" ? "Salidas de inventario" : "Movimientos de inventario"}</T>
      <div style={{ display: "flex", gap: 14, flexWrap: "wrap", alignItems: "center" }}>
        <span>Salidas hoy: <b>{st.datos.salidas_hoy ?? 0}</b></span><span>Vencidos: <b>{st.datos.medicamentos_vencidos ?? 0}</b></span><span>Próx. a vencer: <b>{st.datos.proximos_vencer ?? 0}</b></span>
        {!tipo && <select value={t} onChange={(e) => setT(e.target.value as any)} style={{ ...input, width: 140 }}><option value="">Todos</option><option>INGRESO</option><option>SALIDA</option></select>}
        <input type="date" value={desde} onChange={(e) => setDesde(e.target.value)} style={{ ...input, width: 150 }} /><input type="date" value={hasta} onChange={(e) => setHasta(e.target.value)} style={{ ...input, width: 150 }} />
      </div>
      {error && <div style={{ color: "#c62828" }}>{error}</div>}
      <Tabla cols={cols} filas={datos} />
      {tipo && <div><button style={btn("#28a745")} onClick={() => setF({ motivo: motivos[0] })}>+ Registrar {tipo === "INGRESO" ? "ingreso" : "salida"}</button></div>}
      {f && tipo && (
        <Modal titulo={tipo === "INGRESO" ? "Nuevo ingreso" : "Nueva salida"} onClose={() => setF(null)}>
          <form onSubmit={guardar}>
            <Campo label="Buscar producto"><input style={input} value={f.q ?? ""} onChange={set("q")} placeholder="Nombre…" /></Campo>
            <Campo label="Producto" req><select style={input} required value={f.id_producto ?? ""} onChange={set("id_producto")}><option value="">--</option>{prods.datos.map((p) => <option key={p.id} value={p.id}>{p.Nombre_comercial} (exist. {p.existencia})</option>)}</select></Campo>
            <Campo label="Cantidad" req><input type="number" min={1} style={input} required value={f.cantidad ?? ""} onChange={set("cantidad")} /></Campo>
            <Campo label="Motivo" req><select style={input} value={f.motivo} onChange={set("motivo")}>{motivos.map((m) => <option key={m}>{m}</option>)}</select></Campo>
            {tipo === "INGRESO" ? <>
              <Campo label="Nro. lote (vacío = sin lote)"><input style={input} value={f.numero_lote ?? ""} onChange={set("numero_lote")} /></Campo>
              <Campo label="Vencimiento"><input type="date" style={input} value={f.fecha_vencimiento ?? ""} onChange={set("fecha_vencimiento")} /></Campo>
              <Campo label="Costo unitario"><input type="number" step="0.01" style={input} value={f.costo_unitario ?? ""} onChange={set("costo_unitario")} /></Campo>
            </> : <>
              <Campo label="Lote (vacío = automático: sin lote y luego FEFO)"><select style={input} value={f.id_lote ?? ""} onChange={set("id_lote")}><option value="">Automático</option><option value="SIN">SIN LOTE</option>{lotes.datos.map((l) => <option key={l.id_lote} value={l.id_lote}>{l.numero_lote} · vence {l.fecha_vencimiento} · {l.cantidad_disponible}</option>)}</select></Campo>
              <Campo label="Documento de autorización (medicamento controlado)"><input style={input} value={f.documento_autorizacion ?? ""} onChange={set("documento_autorizacion")} /></Campo>
            </>}
            <Campo label="Documento de referencia"><input style={input} value={f.documento_referencia ?? ""} onChange={set("documento_referencia")} /></Campo>
            <Campo label="Observación"><input style={input} value={f.observacion ?? ""} onChange={set("observacion")} /></Campo>
            <div style={{ textAlign: "right" }}><button type="button" onClick={() => setF(null)} style={{ padding: "8px 20px", marginRight: 8 }}>Cancelar</button><button type="submit" disabled={enviando} style={{ ...btn("var(--primary, #0d6efd)"), opacity: enviando ? 0.6 : 1 }}>{enviando ? "Guardando…" : "Guardar"}</button></div>
          </form>
        </Modal>
      )}
    </Pagina>
  );
}

// ── Traspasos ────────────────────────────────────────────────────────────────
export function Traspasos() {
  const [estado, setEstado] = useState("TODOS");
  const { datos, error, cargar } = useApi<any[]>(`/api/traspasos/listar?estado=${estado}`, (j) => j, []);
  const [f, setF] = useState<any | null>(null);
  const prods = useApi<any[]>(f ? `/api/traspasos/productos?q=${encodeURIComponent(f.q ?? "")}` : null, (j) => j, []);
  const sucs = useApi<any[]>(f ? "/api/traspasos/sucursales" : null, (j) => j, []);
  const [enviando, setEnviando] = useState(false);
  const cols: Col<any>[] = [
    { titulo: "#", ver: (t) => t.id }, { titulo: "Origen", ver: (t) => t.origen_nombre }, { titulo: "Destino", ver: (t) => t.destino_nombre }, { titulo: "Estado", ver: (t) => <Estado e={t.estado} /> },
    { titulo: "Enviado", ver: (t) => String(t.fecha_envio ?? "").slice(0, 16) }, { titulo: "Productos", ver: (t) => t.detalles.map((d: any) => `${d.producto} x${d.cantidad}${d.numero_lote ? " (" + d.numero_lote + ")" : ""}`).join(", ") },
    { titulo: "Acciones", ver: (t) => <>{t.puede_recibir && <button onClick={() => aviso(() => api(`/api/traspasos/confirmar/${t.id}`, "POST"), cargar)}>Recibir</button>} {t.puede_cancelar && <button onClick={() => aviso(() => api(`/api/traspasos/cancelar/${t.id}`, "POST"), cargar)}>Cancelar</button>}</> },
  ];
  async function crear(e: React.FormEvent) {
    e.preventDefault();
    if (enviando) return; setEnviando(true);
    await aviso(() => api("/api/traspasos/crear", "POST", { sucursal_destino_id: Number(f.destino), observacion: f.obs, productos: [{ id_producto: Number(f.id_producto), cantidad: Number(f.cantidad) }] }), () => { setF(null); void cargar(); });
    setEnviando(false);
  }
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  return (
    <Pagina>
      <T>Traspasos entre sucursales</T>
      <select value={estado} onChange={(e) => setEstado(e.target.value)} style={{ ...input, width: 200 }}>{["TODOS", "EN_TRANSITO", "RECIBIDO", "CANCELADO"].map((s) => <option key={s}>{s}</option>)}</select>
      {error && <div style={{ color: "#c62828" }}>{error}</div>}
      <Tabla cols={cols} filas={datos} />
      <div><button style={btn("#28a745")} onClick={() => setF({})}>+ Nuevo traspaso</button></div>
      {f && <Modal titulo="Nuevo traspaso" onClose={() => setF(null)}><form onSubmit={crear}>
        <Campo label="Sucursal destino" req><select style={input} required value={f.destino ?? ""} onChange={set("destino")}><option value="">--</option>{sucs.datos.map((x) => <option key={x.id} value={x.id}>{x.nombre}{x.tipo === "ALMACEN" ? " (almacén)" : ""}</option>)}</select></Campo>
        <Campo label="Buscar producto"><input style={input} value={f.q ?? ""} onChange={set("q")} /></Campo>
        <Campo label="Producto" req><select style={input} required value={f.id_producto ?? ""} onChange={set("id_producto")}><option value="">--</option>{prods.datos.map((p) => <option key={p.id} value={p.id}>{p.nombre} (exist. {p.existencia})</option>)}</select></Campo>
        <Campo label="Cantidad" req><input type="number" min={1} style={input} required value={f.cantidad ?? ""} onChange={set("cantidad")} /></Campo>
        <Campo label="Observación"><input style={input} value={f.obs ?? ""} onChange={set("obs")} /></Campo>
        <div style={{ textAlign: "right" }}><button type="submit" disabled={enviando} style={{ ...btn("var(--primary, #0d6efd)"), opacity: enviando ? 0.6 : 1 }}>{enviando ? "Enviando…" : "Enviar"}</button></div></form></Modal>}
    </Pagina>
  );
}

// ── Alertas de stock ─────────────────────────────────────────────────────────
export function Alertas() {
  const [estado, setEstado] = useState("ACTIVA");
  const { datos, error, cargar } = useApi<any[]>(`/api/alertas-inventario?estado=${estado}`, (j) => j.data, []);
  const est = useApi<any>("/api/alertas-inventario/estadisticas", (j) => j, {});
  const [dlg, setDlg] = useState<Dlg | null>(null);
  const venc = useApi<any>("/api/alertas-inventario/lotes-proximos-vencer?periodo=30", (j) => j, { data: [], vencidos: [] });
  const cols: Col<any>[] = [
    { titulo: "Producto", ver: (a) => a.producto?.Nombre_comercial }, { titulo: "Stock actual", ver: (a) => a.stock_actual, align: "right" }, { titulo: "Stock mínimo", ver: (a) => a.stock_minimo, align: "right" },
    { titulo: "Estado", ver: (a) => <Estado e={a.estado} /> }, { titulo: "Fecha", ver: (a) => String(a.fecha_alerta ?? "").slice(0, 16) },
    { titulo: "", ver: (a) => a.estado === "ACTIVA" && <button onClick={() => setDlg({ titulo: "Resolver alerta", campos: [{ k: "obs", label: "Observación" }], ok: (v) => api(`/api/alertas-inventario/${a.id}/resolver`, "POST", { observacion: v.obs }) })}>Resolver</button> },
  ];
  return (
    <Pagina>
      <T>Alertas de inventario</T>
      <div style={{ display: "flex", gap: 20 }}><span>Activas: <b>{est.datos.total_activas ?? 0}</b></span><span>Críticas: <b>{est.datos.total_criticas ?? 0}</b></span><span>Resueltas hoy: <b>{est.datos.resueltas_hoy ?? 0}</b></span><span>Lotes ≤30d: <b>{venc.datos.total_proximos ?? 0}</b></span><span>Vencidos: <b>{venc.datos.total_vencidos ?? 0}</b></span></div>
      <select value={estado} onChange={(e) => setEstado(e.target.value)} style={{ ...input, width: 180 }}>{["ACTIVA", "RESUELTA"].map((s) => <option key={s}>{s}</option>)}</select>
      {error && <div style={{ color: "#c62828" }}>{error}</div>}
      <Tabla cols={cols} filas={datos} />
      <div><button style={btn("#e67700")} onClick={() => aviso(() => api("/api/alertas-inventario/generar", "POST"), () => { void cargar(); void est.cargar(); void venc.cargar(); })}>Generar alertas</button></div>
      {dlg && <Dialogo dlg={dlg} onClose={() => setDlg(null)} onHecho={() => { void cargar(); void est.cargar(); }} />}
    </Pagina>
  );
}

// ── Clasificación ABC ────────────────────────────────────────────────────────
export function Abc() {
  const [cl, setCl] = useState("");
  const { datos, error, cargar } = useApi<any[]>(`/api/clasificacion-abc?clasificacion=${cl}`, (j) => j.data, []);
  const st = useApi<any>("/api/clasificacion-abc/estadisticas", (j) => j, {});
  const cols: Col<any>[] = [
    { titulo: "Producto", ver: (c) => c.producto?.Nombre_comercial }, { titulo: "Clase", ver: (c) => <b>{c.clasificacion}</b>, align: "center" },
    { titulo: "Monto vendido", ver: (c) => num(c.monto_total_vendido), align: "right" }, { titulo: "Cantidad", ver: (c) => c.cantidad_vendida, align: "right" },
    { titulo: "% ventas", ver: (c) => num(c.porcentaje_ventas) + "%", align: "right" }, { titulo: "Valor inventario", ver: (c) => num(c.valor_inventario), align: "right" },
  ];
  return (
    <Pagina>
      <T>Clasificación ABC</T>
      <div style={{ display: "flex", gap: 24 }}>{(["clase_a", "clase_b", "clase_c"] as const).map((k) => <span key={k}><b>{k.slice(-1).toUpperCase()}</b>: {st.datos[k]?.cantidad ?? 0} productos · {st.datos[k]?.porcentaje_ventas ?? 0}% ventas</span>)}</div>
      <select value={cl} onChange={(e) => setCl(e.target.value)} style={{ ...input, width: 160 }}><option value="">Todas</option><option>A</option><option>B</option><option>C</option></select>
      {error && <div style={{ color: "#c62828" }}>{error}</div>}
      <Tabla cols={cols} filas={datos} />
      <div style={{ display: "flex", gap: 10 }}><button style={btn("#e67700")} onClick={() => aviso(() => api("/api/clasificacion-abc/generar", "POST", { dias_periodo: 90 }).then((j) => ({ message: `Análisis ABC generado con ${j.productos_clasificados} productos clasificados` })), () => { void cargar(); void st.cargar(); })}>Generar análisis (90 días)</button><a style={{ ...btn("#2e7d32"), textDecoration: "none" }} href={`/api/clasificacion-abc/export/excel?clasificacion=${cl}`}>Exportar CSV</a></div>
    </Pagina>
  );
}

// ── Sugerencias de reorden ───────────────────────────────────────────────────
export function Reorden() {
  const [estado, setEstado] = useState("PENDIENTE");
  const { datos, error, cargar } = useApi<any[]>(`/api/sugerencias-reorden?estado=${estado}`, (j) => j.data, []);
  const st = useApi<any>("/api/sugerencias-reorden/estadisticas", (j) => j, {});
  const refrescar = () => { void cargar(); void st.cargar(); };
  const cols: Col<any>[] = [
    { titulo: "Producto", ver: (s) => s.producto?.Nombre_comercial }, { titulo: "Proveedor", ver: (s) => s.proveedor }, { titulo: "Stock", ver: (s) => s.stock_actual, align: "right" },
    { titulo: "Mín", ver: (s) => s.stock_minimo, align: "right" }, { titulo: "Máx", ver: (s) => s.stock_maximo, align: "right" }, { titulo: "Cant. sugerida", ver: (s) => s.cantidad_sugerida, align: "right" },
    { titulo: "Costo total", ver: (s) => num(s.costo_total_sugerido), align: "right" }, { titulo: "Estado", ver: (s) => <Estado e={s.estado} /> },
    { titulo: "", ver: (s) => s.estado === "PENDIENTE" && <>
      <button onClick={() => { const c = prompt("Cantidad", String(s.cantidad_sugerida)); if (c) void aviso(() => api(`/api/sugerencias-reorden/${s.id}/aceptar`, "PUT", { cantidad: Number(c) }), refrescar); }}>Aceptar</button>{" "}
      <button onClick={() => { const r = prompt("Razón de rechazo") ?? ""; void aviso(() => api(`/api/sugerencias-reorden/${s.id}/rechazar`, "PUT", { razon: r }), refrescar); }}>Rechazar</button></> },
  ];
  return (
    <Pagina>
      <T>Sugerencias de reorden</T>
      <div style={{ display: "flex", gap: 20 }}><span>Pendientes: <b>{st.datos.total_pendientes ?? 0}</b></span><span>Inversión sugerida: <b>{num(st.datos.costo_total_sugerido)}</b></span><span>Procesadas: <b>{st.datos.total_procesadas ?? 0}</b></span></div>
      <select value={estado} onChange={(e) => setEstado(e.target.value)} style={{ ...input, width: 180 }}>{["PENDIENTE", "PROCESADA", "RECHAZADA"].map((s) => <option key={s}>{s}</option>)}</select>
      {error && <div style={{ color: "#c62828" }}>{error}</div>}
      <Tabla cols={cols} filas={datos} />
      <div><button style={btn("#e67700")} onClick={() => aviso(() => api("/api/sugerencias-reorden/generar", "POST"), refrescar)}>Generar sugerencias</button></div>
    </Pagina>
  );
}

// ── Stock sin lote / mixto ───────────────────────────────────────────────────
export function SinLote({ mixto }: { mixto?: boolean }) {
  const [todos, setTodos] = useState(false);
  const { datos, error, cargar } = useApi<any[]>(mixto ? "/api/inventario/stock-mixto" : `/api/inventario/stock-sin-lote?todos=${todos ? 1 : 0}`, (j) => j.productos, []);
  const cols: Col<any>[] = [
    { titulo: "Producto", ver: (p) => p.Nombre_comercial }, { titulo: "Marca", ver: (p) => p.marca }, { titulo: "Stock total", ver: (p) => p.stock_total, align: "right" },
    { titulo: "En lotes", ver: (p) => p.en_lotes, align: "right" }, { titulo: "Sin lote", ver: (p) => <b>{p.sin_lote}</b>, align: "right" },
    { titulo: "", ver: (p) => p.sin_lote > 0 && <>
      <button onClick={() => { const fv = prompt("Fecha de vencimiento (AAAA-MM-DD)"); if (!fv) return; const nl = prompt("Número de lote (vacío = automático)") ?? ""; void aviso(() => api(`/api/inventario/stock-sin-lote/${p.id}/regularizar`, "POST", { fecha_vencimiento: fv, numero_lote: nl || undefined }), cargar); }}>Regularizar</button>{" "}
      <button onClick={() => { const c = prompt("Cantidad a dar de baja"); const m = prompt("Motivo"); if (c && m) void aviso(() => api(`/api/inventario/stock-sin-lote/${p.id}/baja`, "POST", { cantidad: Number(c), motivo: m }), cargar); }}>Baja</button></> },
  ];
  return (
    <Pagina>
      <T>{mixto ? "Stock mixto (con lote y sin lote)" : "Stock sin lote"}</T>
      {!mixto && <label><input type="checkbox" checked={todos} onChange={(e) => setTodos(e.target.checked)} /> Mostrar todos los productos</label>}
      {error && <div style={{ color: "#c62828" }}>{error}</div>}
      <Tabla cols={cols} filas={datos} />
    </Pagina>
  );
}
