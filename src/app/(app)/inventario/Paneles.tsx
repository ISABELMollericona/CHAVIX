"use client";
import { useState } from "react";
import { api, btn, Campo, Estado, input, Modal, Pagina, Tabla, useApi, type Col } from "./ui";

/* eslint-disable @typescript-eslint/no-explicit-any */
const T = ({ children }: { children: React.ReactNode }) => <h2 style={{ margin: 0, color: "var(--primary, #0d6efd)" }}>{children}</h2>;
const aviso = async (f: () => Promise<any>, ok?: () => void) => { try { const j = await f(); alert(j.message ?? "Listo"); ok?.(); } catch (e) { alert((e as Error).message); } };
const num = (v: any) => (v === null || v === undefined || v === "" ? "" : Number(v).toLocaleString("es-BO", { maximumFractionDigits: 2 }));

// ── Productos ────────────────────────────────────────────────────────────────
const COLS_PROD = ["Código", "Nombre Comercial", "Nombre Genérico", "Forma Farmacéutica", "Concentración", "Laboratorio", "Acción Terapéutica", "Presentación", "Registro Sanitario", "Marca", "Categoría", "Sub Categoría", "Unidad Medida", "Código Barras", "Código Impuestos", "Producto Impuestos", "Código Actividad", "Precio Compra", "Margen Utilidad[%]", "Precio Venta", "Mínimo Stock", "Máximo Stock", "Ctrl. Inventario", "Estado", "Fecha creación", "Fecha actualización", "Stock"];
export function Productos() {
  const [buscar, setBuscar] = useState("");
  const { datos, error, cargar } = useApi<any[][]>(`/api/productos?buscar=${encodeURIComponent(buscar)}`, (j) => j.productosData, []);
  const marcas = useApi<any[]>("/api/catalogos/marca", (j) => j, []);
  const cats = useApi<any[]>("/api/catalogos/categoria", (j) => j, []);
  const formas = useApi<any[]>("/api/catalogos/formafarmaceutica", (j) => j, []);
  const labs = useApi<any[]>("/api/catalogos/laboratorio", (j) => j, []);
  const unis = useApi<any[]>("/api/catalogos/unidadmedida", (j) => j, []);
  const [cat, setCat] = useState("");
  const subs = useApi<any[]>(cat ? `/api/subcategorias?categoria_id=${cat}&solo_activas=1` : null, (j) => j, []);
  const [sel, setSel] = useState<number | null>(null);
  const [f, setF] = useState<any | null>(null);

  const filas = datos.map((r) => ({ id: r[0] as number, r }));
  const cols: Col<{ id: number; r: any[] }>[] = COLS_PROD.map((t, i) => ({ titulo: t, ver: (x) => (i >= 17 && i <= 19 ? num(x.r[i + 1]) : x.r[i + 1]) }));

  async function abrir(id?: number) {
    if (!id) return setF({ Control_inventario: true, estado: "ACTIVO" });
    const d = await api(`/api/productos/${id}`);
    const sub = subs.datos; void sub;
    setF({ id, codigo: d.codigo, Nombre_comercial: d.nombreComercial, Nombre_generico: d.nombreGenerico, Concentracion: d.concentracion, Presentacion: d.presentacion,
      Cod_barrras: d.codBarras, registro_sanitario: d.registroSanitario, Precio_compra: d.precioCompra, Precio_venta: d.precioVenta, Margen_utilidad: d.margenUtilidad,
      Cantidad_minima_inventario: d.cantMinInventario, Cantidad_maxima_inventario: d.cantMaxInventario, id_marca: d.idMarca ?? "", id_laboratorio: d.idLaboratorio ?? "",
      id_forma_farmaceutica: d.idFormaFarmaceutica ?? "", id_unidad_medida: d.idUnidadMedida ?? "", id_subcategoria: d.idSubcategoria ?? "",
      Control_inventario: d.controlInventario, Receta_medica: d.recetaMedica, Medicamento_controlado: d.medicamentoControlado, mostrar_en_tienda: d.mostrarEnTienda });
  }
  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    await aviso(() => (f.id ? api(`/api/productos/${f.id}`, "PUT", f) : api("/api/productos", "POST", f)), () => { setF(null); void cargar(); });
  }
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value });
  const sel_ = (k: string, lista: any[], etiqueta: string) => <Campo label={etiqueta}><select style={input} value={f[k] ?? ""} onChange={set(k)}><option value="">--</option>{lista.map((o) => <option key={o.id} value={o.id}>{o.nombre}</option>)}</select></Campo>;
  const txt = (k: string, etiqueta: string, req?: boolean, tipo = "text") => <Campo label={etiqueta} req={req}><input type={tipo} style={input} required={req} value={f[k] ?? ""} onChange={set(k)} /></Campo>;

  return (
    <Pagina>
      <T>Productos</T>
      {error && <div style={{ color: "#c62828" }}>{error}</div>}
      <Tabla cols={cols} filas={filas} sel={sel} onSel={setSel} onDbl={(x) => abrir(x.id)}
        extra={<input placeholder="Buscar en servidor…" style={{ ...input, width: 220 }} onKeyDown={(e) => e.key === "Enter" && setBuscar((e.target as HTMLInputElement).value)} />} />
      <div style={{ display: "flex", gap: 10 }}>
        <button style={btn("#28a745")} onClick={() => abrir()}>+ Agregar nuevo</button>
        <button style={btn("#6c757d")} onClick={() => (sel ? abrir(sel) : alert("Seleccione un producto"))}>✎ Editar</button>
        <button style={btn("#e67700")} onClick={() => (sel ? aviso(() => api(`/api/productos/${sel}/toggle-estado`, "POST"), cargar) : alert("Seleccione un producto"))}>Activar/Desactivar</button>
      </div>
      {f && (
        <Modal titulo={f.id ? "Editar producto" : "Nuevo producto"} onClose={() => setF(null)}>
          <form onSubmit={guardar}>
            {txt("codigo", "Código", true)}{txt("Nombre_comercial", "Nombre comercial", true)}{txt("Nombre_generico", "Nombre genérico")}
            {sel_("id_forma_farmaceutica", formas.datos, "Forma farmacéutica")}{txt("Concentracion", "Concentración")}{txt("Presentacion", "Presentación")}
            {sel_("id_marca", marcas.datos.filter((m) => ["ACTIVO", "1"].includes(m.estado)), "Marca")}{sel_("id_laboratorio", labs.datos, "Laboratorio")}
            <Campo label="Categoría"><select style={input} value={cat} onChange={(e) => setCat(e.target.value)}><option value="">--</option>{cats.datos.filter((c) => c.estado === "ACTIVO").map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}</select></Campo>
            {sel_("id_subcategoria", subs.datos, "Subcategoría")}{sel_("id_unidad_medida", unis.datos, "Unidad de medida")}
            {txt("Cod_barrras", "Código de barras")}{txt("registro_sanitario", "Registro sanitario")}
            {txt("Precio_compra", "Precio compra", false, "number")}{txt("Margen_utilidad", "Margen utilidad [%]", false, "number")}{txt("Precio_venta", "Precio venta", false, "number")}
            {txt("Cantidad_minima_inventario", "Stock mínimo", false, "number")}{txt("Cantidad_maxima_inventario", "Stock máximo", false, "number")}
            {([["Control_inventario", "Control de inventario"], ["Receta_medica", "Receta médica"], ["Medicamento_controlado", "Medicamento controlado"], ["mostrar_en_tienda", "Mostrar en tienda"]] as const).map(([k, l]) =>
              <label key={k} style={{ display: "block", marginBottom: 6 }}><input type="checkbox" checked={!!f[k]} onChange={set(k)} /> {l}</label>)}
            <div style={{ textAlign: "right", marginTop: 18 }}><button type="button" onClick={() => setF(null)} style={{ padding: "8px 20px", marginRight: 8 }}>Cancelar</button><button type="submit" style={btn("var(--primary, #0d6efd)")}>Guardar</button></div>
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
  const ajustar = () => {
    if (!sel) return alert("Seleccione un lote");
    const tipo = prompt("Tipo: VENTA, DEVOLUCION o AJUSTE", "AJUSTE"); const cantidad = prompt("Cantidad"); const motivo = prompt("Motivo (mín. 5 caracteres)");
    if (tipo && cantidad && motivo) void aviso(() => api(`/api/lotes/${sel}/cantidad`, "PUT", { tipo, cantidad: Number(cantidad), motivo }), cargar);
  };
  const descartar = () => { if (!sel) return alert("Seleccione un lote"); const motivo = prompt("Motivo del descarte"); if (motivo) void aviso(() => api(`/api/lotes/${sel}/descartar`, "PUT", { motivo }), cargar); };
  return (
    <Pagina>
      <T>Lotes de medicamentos</T>
      <div style={{ display: "flex", gap: 20 }}>
        <span style={{ color: "#c62828" }}>Vencidos: {al.datos.vencidos ?? 0}</span><span style={{ color: "#e67700" }}>Críticos (≤7d): {al.datos.criticos ?? 0}</span><span>Próximos (≤30d): {al.datos.proximosVencer ?? 0}</span>
        <select value={estado} onChange={(e) => setEstado(e.target.value)} style={{ ...input, width: 180 }}><option value="">Todos los estados</option>{["ACTIVO", "PARCIAL", "AGOTADO", "VENCIDO", "DESCARTADO"].map((s) => <option key={s}>{s}</option>)}</select>
      </div>
      {error && <div style={{ color: "#c62828" }}>{error}</div>}
      <Tabla cols={cols} filas={datos} sel={sel} onSel={setSel} />
      <div style={{ display: "flex", gap: 10 }}><button style={btn("#6c757d")} onClick={ajustar}>Ajustar cantidad</button><button style={btn("#c62828")} onClick={descartar}>Descartar lote</button><a style={{ ...btn("#2e7d32"), textDecoration: "none" }} href="/api/lotes/export/csv">Exportar CSV</a></div>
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
            <div style={{ textAlign: "right" }}><button type="button" onClick={() => setF(null)} style={{ padding: "8px 20px", marginRight: 8 }}>Cancelar</button><button type="submit" style={btn("var(--primary, #0d6efd)")}>Guardar</button></div>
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
  const cols: Col<any>[] = [
    { titulo: "#", ver: (t) => t.id }, { titulo: "Origen", ver: (t) => t.origen_nombre }, { titulo: "Destino", ver: (t) => t.destino_nombre }, { titulo: "Estado", ver: (t) => <Estado e={t.estado} /> },
    { titulo: "Enviado", ver: (t) => String(t.fecha_envio ?? "").slice(0, 16) }, { titulo: "Productos", ver: (t) => t.detalles.map((d: any) => `${d.producto} x${d.cantidad}${d.numero_lote ? " (" + d.numero_lote + ")" : ""}`).join(", ") },
    { titulo: "Acciones", ver: (t) => <>{t.puede_recibir && <button onClick={() => aviso(() => api(`/api/traspasos/confirmar/${t.id}`, "POST"), cargar)}>Recibir</button>} {t.puede_cancelar && <button onClick={() => aviso(() => api(`/api/traspasos/cancelar/${t.id}`, "POST"), cargar)}>Cancelar</button>}</> },
  ];
  async function crear(e: React.FormEvent) {
    e.preventDefault();
    await aviso(() => api("/api/traspasos/crear", "POST", { sucursal_destino_id: Number(f.destino), observacion: f.obs, productos: [{ id_producto: Number(f.id_producto), cantidad: Number(f.cantidad) }] }), () => { setF(null); void cargar(); });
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
        <Campo label="ID sucursal destino" req><input type="number" style={input} required value={f.destino ?? ""} onChange={set("destino")} /></Campo>
        <Campo label="Buscar producto"><input style={input} value={f.q ?? ""} onChange={set("q")} /></Campo>
        <Campo label="Producto" req><select style={input} required value={f.id_producto ?? ""} onChange={set("id_producto")}><option value="">--</option>{prods.datos.map((p) => <option key={p.id} value={p.id}>{p.nombre} (exist. {p.existencia})</option>)}</select></Campo>
        <Campo label="Cantidad" req><input type="number" min={1} style={input} required value={f.cantidad ?? ""} onChange={set("cantidad")} /></Campo>
        <Campo label="Observación"><input style={input} value={f.obs ?? ""} onChange={set("obs")} /></Campo>
        <div style={{ textAlign: "right" }}><button type="submit" style={btn("var(--primary, #0d6efd)")}>Enviar</button></div></form></Modal>}
    </Pagina>
  );
}

// ── Alertas de stock ─────────────────────────────────────────────────────────
export function Alertas() {
  const [estado, setEstado] = useState("ACTIVA");
  const { datos, error, cargar } = useApi<any[]>(`/api/alertas-inventario?estado=${estado}`, (j) => j.data, []);
  const est = useApi<any>("/api/alertas-inventario/estadisticas", (j) => j, {});
  const venc = useApi<any>("/api/alertas-inventario/lotes-proximos-vencer?periodo=30", (j) => j, { data: [], vencidos: [] });
  const cols: Col<any>[] = [
    { titulo: "Producto", ver: (a) => a.producto?.Nombre_comercial }, { titulo: "Stock actual", ver: (a) => a.stock_actual, align: "right" }, { titulo: "Stock mínimo", ver: (a) => a.stock_minimo, align: "right" },
    { titulo: "Estado", ver: (a) => <Estado e={a.estado} /> }, { titulo: "Fecha", ver: (a) => String(a.fecha_alerta ?? "").slice(0, 16) },
    { titulo: "", ver: (a) => a.estado === "ACTIVA" && <button onClick={() => { const o = prompt("Observación"); if (o !== null) void aviso(() => api(`/api/alertas-inventario/${a.id}/resolver`, "POST", { observacion: o }), cargar); }}>Resolver</button> },
  ];
  return (
    <Pagina>
      <T>Alertas de inventario</T>
      <div style={{ display: "flex", gap: 20 }}><span>Activas: <b>{est.datos.total_activas ?? 0}</b></span><span>Críticas: <b>{est.datos.total_criticas ?? 0}</b></span><span>Resueltas hoy: <b>{est.datos.resueltas_hoy ?? 0}</b></span><span>Lotes ≤30d: <b>{venc.datos.total_proximos ?? 0}</b></span><span>Vencidos: <b>{venc.datos.total_vencidos ?? 0}</b></span></div>
      <select value={estado} onChange={(e) => setEstado(e.target.value)} style={{ ...input, width: 180 }}>{["ACTIVA", "RESUELTA"].map((s) => <option key={s}>{s}</option>)}</select>
      {error && <div style={{ color: "#c62828" }}>{error}</div>}
      <Tabla cols={cols} filas={datos} />
      <div><button style={btn("#e67700")} onClick={() => aviso(() => api("/api/alertas-inventario/generar", "POST"), () => { void cargar(); void est.cargar(); })}>Generar alertas</button></div>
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
