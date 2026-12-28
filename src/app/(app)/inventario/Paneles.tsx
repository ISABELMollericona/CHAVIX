"use client";
import { useCallback, useEffect, useState, useRef } from "react";
import ProductoEditarModal from "@/components/comunes/ProductoEditarModal";
import PrintFormatSelector from "@/components/comunes/PrintFormatSelector";
import { api, btn, Campo, confirmar, Estado, input, Modal, notificar, Pagina, Tabla, useApi, type Col } from "./ui";
import { boton, imprimirLista, MenuContextual } from "./util";
// La base guarda las marcas de tiempo en UTC (sin zona); se muestran en hora de Bolivia.
const hora = (s: unknown) => { const t = String(s ?? "").trim().replace(" ", "T"); if (!t) return ""; const d = new Date(/(Z|[+-]\d\d(:?\d\d)?)$/.test(t) ? t : `${t}Z`); return Number.isNaN(d.getTime()) ? String(s) : new Date(+d - 4 * 3600_000).toISOString().slice(0, 16).replace("T", " "); };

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

// ── Lotes (inventario/lotes.blade.php) ───────────────────────────────────────
const alertaLote = (d: number) => (d < 0 ? ["VENCIDO", "#c62828"] : d < 7 ? ["CRÍTICO", "#e65100"] : d < 30 ? ["PRÓXIMO", "#f9a825"] : null);
async function todosLosLotes(estado: string) {
  const todo: any[] = [];
  for (let page = 1; page <= 200; page++) {
    const j = await api(`/api/lotes?estado=${estado}&page=${page}`);
    todo.push(...j.data);
    if (page >= j.pagination.last_page) break;
  }
  return { data: todo };
}
export function Lotes() {
  const [estado, setEstado] = useState("");
  const [datos, setDatos] = useState<any[]>([]);
  const [error, setError] = useState("");
  const cargar = useCallback(async () => { try { setDatos((await todosLosLotes(estado)).data); setError(""); } catch (e) { setError((e as Error).message); } }, [estado]);
  useEffect(() => { void cargar(); }, [cargar]);
  const VACIO = { q: "", producto: "", desde: "", hasta: "", rapido: "" };
  const [flt, setFlt] = useState(VACIO);
  const [sel, setSel] = useState<number | null>(null);
  const [dlg, setDlg] = useState<Dlg | null>(null);
  const [descarte, setDescarte] = useState<any | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number; id: number } | null>(null);
  const [editar, setEditar] = useState<number | null>(null);
  const vis = datos.filter((l) => (!flt.q || String(l.producto?.Nombre_comercial ?? "").toLowerCase().includes(flt.q.toLowerCase()))
    && (!flt.producto || String(l.id_producto) === flt.producto) && (!flt.desde || l.fecha_vencimiento >= flt.desde) && (!flt.hasta || l.fecha_vencimiento <= flt.hasta)
    && (!flt.rapido || (Number(l.cantidad_actual) > 0 && (flt.rapido === "vencidos" ? l.dias_para_vencer < 0 : l.dias_para_vencer >= 0 && l.dias_para_vencer < 30))));
  const productos = [...new Map(datos.map((l) => [l.id_producto, l.producto?.Nombre_comercial])).entries()].sort((a, b) => String(a[1]).localeCompare(String(b[1])));
  const ver = (l: any) => notificar([`Lote: ${l.numero_lote}`, `Estado: ${l.estado}`, `Stock: ${l.cantidad_actual}`, `Fabricación: ${l.fecha_fabricacion ?? "—"}`, `Vencimiento: ${l.fecha_vencimiento}`, `Costo unitario: ${num(l.costo_unitario) || "—"}`, `Observación: ${l.observacion || "—"}`].join("\n"));
  const cols: Col<any>[] = [
    { titulo: "Producto", ver: (l) => l.producto?.Nombre_comercial }, { titulo: "Lote", ver: (l) => l.numero_lote }, { titulo: "Stock", ver: (l) => l.cantidad_actual, align: "right" },
    { titulo: "Vencimiento", ver: (l) => l.fecha_vencimiento }, { titulo: "Días para Vencer", ver: (l) => `${l.dias_para_vencer} días`, align: "right" },
    { titulo: "Alerta", ver: (l) => { const a = Number(l.cantidad_actual) > 0 ? alertaLote(l.dias_para_vencer) : null; return a ? <b style={{ color: a[1] }}>{a[0]}</b> : ""; } },
    { titulo: "Estado", ver: (l) => l.estado },
    { titulo: "Proveedor", ver: (l) => l.proveedor ?? "N/A" },
    { titulo: "Acciones", ver: (l) => <><button onClick={() => ver(l)}>Ver</button> {l.dias_para_vencer < 0 && Number(l.cantidad_actual) > 0 && !["DESCARTADO", "INACTIVO"].includes(l.estado) &&<button onClick={() => setDescarte(l)}>Descartar</button>}</> },
  ];
  const elegido = () => datos.find((x) => x.id === sel);
  const ajustar = () => {
    const l = elegido(); if (!l) return notificar("Seleccione un lote", true);
    setDlg({ titulo: `Ajustar cantidad: ${l.producto?.Nombre_comercial} · ${l.numero_lote}`, campos: [
      { k: "tipo", label: "Tipo", req: true, tipo: "select", opciones: ["AJUSTE", "VENTA", "DEVOLUCION"], def: "AJUSTE" },
      { k: "cantidad", label: "Cantidad", tipo: "number", req: true },
      { k: "motivo", label: "Motivo (mín. 5 caracteres)", req: true }],
      ok: (v) => api(`/api/lotes/${l.id}/cantidad`, "PUT", { tipo: v.tipo, cantidad: Number(v.cantidad), motivo: v.motivo }) });
  };
  const kpi = (t: string, v: number) => <div style={{ border: "1px solid #ddd", borderRadius: 8, padding: "8px 16px" }}><div style={{ fontSize: "0.8rem", color: "#777" }}>{t}</div><b style={{ fontSize: "1.4rem" }}>{v}</b></div>;
  return (
    <Pagina>
      <T>Control de Lotes de Medicamentos</T>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        {boton("var(--primary, #0d6efd)", "Actualizar", () => void cargar())}
        {boton("#6c757d", "Próximos a vencer", () => setFlt({ ...flt, rapido: "proximos" }))}
        {boton("#c62828", "Vencidos", () => setFlt({ ...flt, rapido: "vencidos" }))}
      </div>
      <div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
        {kpi("Lotes Activos", datos.filter((l) => l.estado === "ACTIVO").length)}
        {kpi("Próximos a Vencer (< 30 días)", datos.filter((l) => Number(l.cantidad_actual) > 0 && l.dias_para_vencer >= 0 && l.dias_para_vencer < 30).length)}
        {kpi("Vencidos", datos.filter((l) => Number(l.cantidad_actual) > 0 && l.dias_para_vencer < 0).length)}
      </div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <input placeholder="Buscar producto..." value={flt.q} onChange={(e) => setFlt({ ...flt, q: e.target.value })} style={{ ...input, width: 220 }} />
        <select value={flt.producto} onChange={(e) => setFlt({ ...flt, producto: e.target.value })} style={{ ...input, width: 240 }}><option value="">Todos los productos</option>{productos.map(([id, nom]) => <option key={id} value={id}>{nom}</option>)}</select>
        <input type="date" aria-label="Vence desde" value={flt.desde} onChange={(e) => setFlt({ ...flt, desde: e.target.value })} style={{ ...input, width: 150 }} />
        <input type="date" aria-label="Vence hasta" value={flt.hasta} onChange={(e) => setFlt({ ...flt, hasta: e.target.value })} style={{ ...input, width: 150 }} />
        <select value={estado} onChange={(e) => setEstado(e.target.value)} style={{ ...input, width: 180 }}><option value="">Todos los estados</option>{["ACTIVO", "PARCIAL", "AGOTADO", "VENCIDO", "DESCARTADO", "INACTIVO"].map((x) => <option key={x}>{x}</option>)}</select>
        {boton("#6c757d", "Limpiar", () => { setFlt(VACIO); setEstado(""); })}
      </div>
      {error && <div style={{ color: "#c62828" }}>{error}</div>}
      <Tabla informe={{ titulo: "Control de lotes" }} cols={cols} filas={vis} buscar={false} sel={sel} onSel={setSel} onMenu={(l, x, y) => setMenu({ id: l.id_producto, x, y })} />
      <div style={{ display: "flex", gap: 10 }}>{boton("#6c757d", "Ajustar cantidad", ajustar)}<a style={{ ...btn("#2e7d32"), textDecoration: "none" }} href="/api/lotes/export/csv" download>Exportar CSV</a></div>
      {descarte && <Modal titulo="Descartar Lote" onClose={() => setDescarte(null)}>
        <p>¿Descartar lote <b>{descarte.numero_lote}</b>?</p>
        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>{boton("#6c757d", "Cancelar", () => setDescarte(null))}
          {boton("#c62828", "Descartar", () => void aviso(() => api(`/api/lotes/${descarte.id}/descartar`, "PUT", { motivo: "Descarte manual desde inventario" }), () => { setDescarte(null); void cargar(); }))}</div>
      </Modal>}
      {dlg && <Dialogo dlg={dlg} onClose={() => setDlg(null)} onHecho={() => void cargar()} />}
      <MenuContextual en={menu} onCerrar={() => setMenu(null)} opciones={[{ texto: "Editar Producto", accion: () => setEditar(menu!.id) }]} />
      <ProductoEditarModal abierto={editar !== null} productoId={editar} puedeEditar onCerrar={() => setEditar(null)} onGuardado={() => void cargar()} />
    </Pagina>
  );
}

// ── Movimientos (solo listado) ───────────────────────────────────────────────
export function Movimientos() {
  const [t, setT] = useState("");
  const [desde, setDesde] = useState(""); const [hasta, setHasta] = useState("");
  const { datos, error } = useApi<any[]>(`/api/movimientos-inventario?tipo=${t}&fecha_inicio=${desde}&fecha_fin=${hasta}`, (j) => j.data, []);
  const cols: Col<any>[] = [
    { titulo: "Fecha", ver: (m) => hora(m.created_at) }, { titulo: "Tipo", ver: (m) => m.tipo }, { titulo: "Motivo", ver: (m) => m.motivo },
    { titulo: "Producto", ver: (m) => m.producto?.Nombre_comercial }, { titulo: "Lote", ver: (m) => m.lotes_usados ?? m.numero_lote ?? "SIN LOTE" }, { titulo: "Cantidad", ver: (m) => m.cantidad, align: "right" },
    { titulo: "Stock ant.", ver: (m) => m.stock_anterior, align: "right" }, { titulo: "Stock post.", ver: (m) => m.stock_posterior, align: "right" },
    { titulo: "Documento", ver: (m) => m.documento_referencia }, { titulo: "Fecha doc.", ver: (m) => m.fecha_documento }, { titulo: "Observación", ver: (m) => m.observacion }, { titulo: "Usuario", ver: (m) => [m.usuario?.nombre, m.usuario?.apellidos].filter(Boolean).join(" ") },
  ];
  return (
    <Pagina>
      <T>Movimientos de inventario</T>
      <div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
        <select value={t} onChange={(e) => setT(e.target.value)} style={{ ...input, width: 140 }}><option value="">Todos</option><option>INGRESO</option><option>SALIDA</option></select>
        <input type="date" value={desde} onChange={(e) => setDesde(e.target.value)} style={{ ...input, width: 150 }} /><input type="date" value={hasta} onChange={(e) => setHasta(e.target.value)} style={{ ...input, width: 150 }} />
      </div>
      {error && <div style={{ color: "#c62828" }}>{error}</div>}
      <Tabla cols={cols} filas={datos} informe={{ titulo: "Movimientos de inventario", resumen: { "Tipo": t || "Todos", "Desde": desde || "Todo", "Hasta": hasta || "Hoy" } }} />
    </Pagina>
  );
}

// ── Traspasos (content/inventario_traspasos.blade.php) ───────────────────────
export function Traspasos() {
  const [estado, setEstado] = useState("TODOS");
  const { datos, error, cargar } = useApi<any[]>(`/api/traspasos/listar?estado=${estado}`, (j) => j, []);
  const sucs = useApi<any[]>("/api/traspasos/sucursales", (j) => j, []);
  const [destino, setDestino] = useState(""); const [obs, setObs] = useState("");
  const [q, setQ] = useState(""); const [idProd, setIdProd] = useState(""); const [cant, setCant] = useState("1");
  const [items, setItems] = useState<{ id_producto: number; nombre: string; cantidad: number }[]>([]);
  const prods = useApi<any[]>(`/api/traspasos/productos?q=${encodeURIComponent(q)}`, (j) => j, []);
  const [enviando, setEnviando] = useState(false);
  const [formato, setFormato] = useState(false);
  const visibles = useRef<any[]>([]);
  const detalle = (t: any) => t.detalles.map((d: any) => `${d.producto} x${d.cantidad}${d.numero_lote ? " (" + d.numero_lote + ")" : ""}`).join(", ");
  const accion = async (pregunta: string, url: string) => { if (await confirmar(pregunta)) void aviso(() => api(url, "POST"), () => { void cargar(); void prods.cargar(); }); };
  const cols: Col<any>[] = [
    { titulo: "#", ver: (t) => t.id }, { titulo: "Origen", ver: (t) => t.origen_nombre }, { titulo: "Destino", ver: (t) => t.destino_nombre }, { titulo: "Estado", ver: (t) => <Estado e={t.estado} /> },
    { titulo: "Enviado", ver: (t) => hora(t.fecha_envio) }, { titulo: "Productos", ver: detalle }, { titulo: "Observación", ver: (t) => t.observacion },
    { titulo: "Acciones", ver: (t) => <>{t.puede_recibir && <button onClick={() => accion("¿Confirmar la recepción de este traspaso?", `/api/traspasos/confirmar/${t.id}`)}>Recibir</button>} {t.puede_cancelar && <button onClick={() => accion("¿Cancelar este traspaso? El stock volverá al origen.", `/api/traspasos/cancelar/${t.id}`)}>Cancelar</button>}</> },
  ];
  function agregar() {
    const p = prods.datos.find((x) => String(x.id) === idProd);
    const n = Number(cant);
    if (!p) return notificar("Seleccione un producto", true);
    if (!Number.isInteger(n) || n < 1) return notificar("La cantidad debe ser un entero mayor a 0", true);
    setItems([...items.filter((x) => x.id_producto !== p.id), { id_producto: p.id, nombre: p.nombre, cantidad: n }]);
    setIdProd(""); setCant("1");
  }
  async function enviar() {
    if (enviando) return;
    if (!items.length) return notificar("Agregue al menos un producto", true);
    if (!destino) return notificar("Seleccione la sucursal destino", true);
    setEnviando(true);
    await aviso(() => api("/api/traspasos/crear", "POST", { sucursal_destino_id: Number(destino), observacion: obs, productos: items }), () => { setItems([]); setObs(""); void cargar(); void prods.cargar(); });
    setEnviando(false);
  }
  return (
    <Pagina>
      <T>Nuevo traspaso entre sucursales</T>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "flex-end" }}>
        <label>Destino <span style={{ color: "red" }}>*</span><select style={{ ...input, width: 240, display: "block" }} value={destino} onChange={(e) => setDestino(e.target.value)}><option value="">Seleccione…</option>{sucs.datos.map((x) => <option key={x.id} value={x.id}>{x.nombre}{x.tipo === "ALMACEN" ? " (almacén)" : ""}</option>)}</select></label>
        <label style={{ flex: 1 }}>Observación<input style={{ ...input, display: "block" }} value={obs} onChange={(e) => setObs(e.target.value)} /></label>
        <button type="button" style={{ ...btn("var(--primary, #0d6efd)"), opacity: enviando ? 0.6 : 1 }} disabled={enviando} onClick={enviar}>{enviando ? "Enviando…" : "Enviar"}</button>
      </div>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
        <b>Producto y cantidad <span style={{ color: "red" }}>*</span></b>
        <input placeholder="Buscar producto..." style={{ ...input, width: 220 }} value={q} onChange={(e) => setQ(e.target.value)} />
        <select style={{ ...input, width: 320 }} value={idProd} onChange={(e) => setIdProd(e.target.value)}><option value="">Producto…</option>{prods.datos.map((p) => <option key={p.id} value={p.id}>{p.nombre} (exist. {p.existencia})</option>)}</select>
        <input type="number" min={1} aria-label="Cantidad" style={{ ...input, width: 90 }} value={cant} onChange={(e) => setCant(e.target.value)} />
        {boton("#28a745", "+ Agregar", agregar)}
      </div>
      {!!items.length && <table style={{ borderCollapse: "collapse", maxWidth: 600 }}><thead><tr><th style={{ textAlign: "left" }}>Producto</th><th>Cantidad</th><th /></tr></thead>
        <tbody>{items.map((x) => <tr key={x.id_producto} style={{ borderTop: "1px solid #ddd" }}><td>{x.nombre}</td><td style={{ textAlign: "center" }}>{x.cantidad}</td><td><button type="button" onClick={() => setItems(items.filter((y) => y !== x))}>Quitar</button></td></tr>)}</tbody></table>}
      <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
        <b>Traspasos</b>
        <select value={estado} onChange={(e) => setEstado(e.target.value)} style={{ ...input, width: 180 }}>{[["TODOS", "Todos"], ["EN_TRANSITO", "En tránsito"], ["RECIBIDO", "Recibidos"], ["CANCELADO", "Cancelados"]].map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
        {boton("var(--primary, #0d6efd)", "Recargar", () => void cargar())}{boton("#6c757d", "Imprimir", () => (datos.length ? setFormato(true) : notificar("No hay traspasos para imprimir.", true)))}
      </div>
      {error && <div style={{ color: "#c62828" }}>{error}</div>}
      <Tabla visibles={visibles} cols={cols} filas={datos} informe={{ titulo: "Traspasos", soloExcel: true }} />
      <PrintFormatSelector abierto={formato} onCerrar={() => setFormato(false)} onElegir={(f) => imprimirLista("Traspasos", ["#", "Origen", "Destino", "Estado", "Enviado", "Productos"], visibles.current.map((t) => [t.id, t.origen_nombre, t.destino_nombre, t.estado, hora(t.fecha_envio), detalle(t)]), f === "thermal")} />
    </Pagina>
  );
}

// ── Alertas (inventario/alertas.blade.php) ───────────────────────────────────
export function Alertas() {
  useEffect(() => { document.body.dataset.catalogo = "alertas"; return () => { delete document.body.dataset.catalogo; }; }, []);
  const [pest, setPest] = useState(0);
  const [estado, setEstado] = useState("ACTIVA");
  const [periodo, setPeriodo] = useState("7");
  const { datos, error, cargar } = useApi<any[]>(`/api/alertas-inventario?estado=${estado}`, (j) => j.data, []);
  const venc = useApi<any>(`/api/alertas-inventario/lotes-proximos-vencer?periodo=${periodo}`, (j) => j, { data: [], vencidos: [] });
  const [dlg, setDlg] = useState<Dlg | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number; id: number } | null>(null);
  const [editar, setEditar] = useState<number | null>(null);
  const dias = (f: string) => Math.ceil((new Date(f + "T00:00:00").getTime() - Date.now()) / 86400000);
  const cols: Col<any>[] = [
    { titulo: "Producto", ver: (a) => a.producto?.Nombre_comercial }, { titulo: "Stock Actual", ver: (a) => a.stock_actual, align: "right" }, { titulo: "Stock Mínimo", ver: (a) => a.stock_minimo, align: "right" },
    { titulo: "Diferencia", ver: (a) => { const d = (a.stock_actual || 0) - (a.stock_minimo || 0); return <b style={{ color: d <= 0 ? "#c62828" : "#2e7d32" }}>{d > 0 ? `+${d}` : d}</b>; }, align: "right" },
    { titulo: "Estado", ver: (a) => <Estado e={a.estado} /> }, { titulo: "Observación", ver: (a) => a.observacion }, { titulo: "Fecha Alerta", ver: (a) => hora(a.fecha_alerta) },
    { titulo: "", ver: (a) => a.estado === "ACTIVA" && <button onClick={() => setDlg({ titulo: "Resolver alerta", campos: [{ k: "obs", label: "Observación" }], ok: (v) => api(`/api/alertas-inventario/${a.id}/resolver`, "POST", { observacion: v.obs }) })}>Resolver</button> },
  ];
  const colsL: Col<any>[] = [
    { titulo: "Producto", ver: (l) => l.producto?.Nombre_comercial }, { titulo: "Lote #", ver: (l) => l.numero_lote }, { titulo: "Fecha Vencimiento", ver: (l) => l.fecha_vencimiento },
    { titulo: "Días Restantes", ver: (l) => dias(l.fecha_vencimiento), align: "right" }, { titulo: "Proveedor", ver: (l) => l.proveedor ?? "N/A" }, { titulo: "Cantidad", ver: (l) => l.cantidad_actual, align: "right" },
    { titulo: "Estado", ver: (l) => { const d = dias(l.fecha_vencimiento); return <b style={{ color: d <= 0 ? "#c62828" : "#e67700" }}>{d <= 0 ? "VENCIDO" : d <= 7 ? "CRÍTICO" : "PRÓXIMO"}</b>; } },
  ];
  const menuProd = (f: any, x: number, y: number) => setMenu({ id: f.id_producto, x, y });
  const tabBtn = (i: number, t: string) => <button type="button" onClick={() => setPest(i)} style={{ padding: "8px 16px", background: "none", border: "none", borderBottom: pest === i ? "3px solid var(--primary, #0d6efd)" : "3px solid transparent", fontWeight: 600, cursor: "pointer" }}>{t}</button>;
  return (
    <Pagina>
      <T>Alertas de Inventario</T>
      <div style={{ display: "flex", borderBottom: "1px solid #ddd" }}>{tabBtn(0, "Stock Bajo")}{tabBtn(1, "Lotes por Vencer")}</div>
      {pest === 0 ? <>
        <div style={{ display: "flex", gap: 10 }}>
          <select value={estado} onChange={(e) => setEstado(e.target.value)} style={{ ...input, width: 180 }}><option>ACTIVA</option><option>RESUELTA</option></select>
          {boton("#e67700", "Generar alertas", () => void aviso(() => api("/api/alertas-inventario/generar", "POST"), () => void cargar()))}
        </div>
        {error && <div style={{ color: "#c62828" }}>{error}</div>}
        <Tabla key="stock" informe={{ titulo: "Alertas de stock bajo", resumen: { "Estado": estado } }} cols={cols} filas={datos} onMenu={menuProd} />
      </> : <>
        <div style={{ display: "flex", gap: 24 }}><span>Próximos a Vencer: <b>{venc.datos.total_proximos ?? 0}</b></span><span>Vencidos Ya: <b style={{ color: "#c62828" }}>{venc.datos.total_vencidos ?? 0}</b></span></div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <span>Alertar dentro de:</span>
          {[["7", "1 Semana"], ["30", "1 Mes"], ["60", "2 Meses"], ["90", "3 Meses"], ["150", "5 Meses"]].map(([v, t]) => <button key={v} type="button" onClick={() => setPeriodo(v)} style={periodo === v ? btn("var(--primary, #0d6efd)") : { ...btn("#fff"), color: "#333", border: "1px solid #ccc" }}>{t}</button>)}
          {boton("var(--primary, #0d6efd)", "Actualizar", () => void venc.cargar())}
        </div>
        {venc.error && <div style={{ color: "#c62828" }}>{venc.error}</div>}
        <Tabla key="lotes" informe={{ titulo: "Lotes por vencer" }} cols={colsL} filas={[...(venc.datos.vencidos ?? []), ...(venc.datos.data ?? [])]} onMenu={menuProd} />
      </>}
      {dlg && <Dialogo dlg={dlg} onClose={() => setDlg(null)} onHecho={() => void cargar()} />}
      <MenuContextual en={menu} onCerrar={() => setMenu(null)} opciones={[{ texto: "Editar Producto", accion: () => setEditar(menu!.id) }]} />
      <ProductoEditarModal abierto={editar !== null} productoId={editar} puedeEditar onCerrar={() => setEditar(null)} onGuardado={() => void cargar()} />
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
      <Tabla cols={cols} filas={datos} informe={{ titulo: "Clasificación ABC", resumen: { "Clase": cl || "Todas" } }} />
      <div style={{ display: "flex", gap: 10 }}><button style={btn("#e67700")} onClick={() => aviso(() => api("/api/clasificacion-abc/generar", "POST", { dias_periodo: 90 }).then((j) => ({ message: `Análisis ABC generado con ${j.productos_clasificados} productos clasificados` })), () => { void cargar(); void st.cargar(); })}>Generar análisis (90 días)</button><a style={{ ...btn("#2e7d32"), textDecoration: "none" }} href={`/api/clasificacion-abc/export/excel?clasificacion=${cl}`}>Exportar CSV</a></div>
    </Pagina>
  );
}

// ── Sugerencias de reorden (compras/sugerencias-reorden.blade.php) ───────────
export function Reorden() {
  const [estado, setEstado] = useState("PENDIENTE");
  const { datos, error, cargar } = useApi<any[]>(`/api/sugerencias-reorden?estado=${estado}`, (j) => j.data, []);
  const st = useApi<any>("/api/sugerencias-reorden/estadisticas", (j) => j, {});
  const [aceptar, setAceptar] = useState<any | null>(null);
  const [enviando, setEnviando] = useState(false);
  const refrescar = () => { void cargar(); void st.cargar(); };
  async function enviarAceptar(e: React.FormEvent) {
    e.preventDefault();
    if (enviando) return;
    const c = Number(aceptar.cantidad);
    if (!Number.isInteger(c) || c < 1) return notificar("La cantidad debe ser un entero mayor a 0", true);
    setEnviando(true);
    await aviso(() => api(`/api/sugerencias-reorden/${aceptar.id}/aceptar`, "PUT", { cantidad: c }), () => { setAceptar(null); refrescar(); });
    setEnviando(false);
  }
  const rechazar = async (s: any) => { if (await confirmar("¿Rechazar esta sugerencia?")) void aviso(() => api(`/api/sugerencias-reorden/${s.id}/rechazar`, "PUT", { razon: "" }), refrescar); };
  const cols: Col<any>[] = [
    { titulo: "Producto", ver: (s) => s.producto?.Nombre_comercial }, { titulo: "Stock Actual", ver: (s) => s.stock_actual, align: "right" }, { titulo: "Stock Mínimo", ver: (s) => s.stock_minimo, align: "right" },
    { titulo: "Stock Máximo", ver: (s) => s.stock_maximo, align: "right" }, { titulo: "Cant. Sugerida", ver: (s) => <b>{s.cantidad_sugerida}</b>, align: "right" },
    { titulo: "Costo Unitario", ver: (s) => num(s.costo_unitario), align: "right" }, { titulo: "Costo Total", ver: (s) => num(s.costo_total_sugerido), align: "right" },
    { titulo: "Proveedor", ver: (s) => s.proveedor ?? "N/A" }, { titulo: "Estado", ver: (s) => <Estado e={s.estado} /> },
    { titulo: "Acciones", ver: (s) => s.estado === "PENDIENTE" ? <><button onClick={() => setAceptar({ id: s.id, nombre: s.producto?.Nombre_comercial, cantidad: String(s.cantidad_sugerida) })}>Aceptar</button> <button onClick={() => rechazar(s)}>Rechazar</button></> : "-" },
  ];
  const kpi = (t: string, v: React.ReactNode) => <span>{t}: <b>{v}</b></span>;
  return (
    <Pagina>
      <T>Sugerencias de Reorden</T>
      <div style={{ display: "flex", gap: 10 }}>{boton("var(--primary, #0d6efd)", "Actualizar", refrescar)}{boton("#28a745", "Generar Sugerencias", () => void aviso(() => api("/api/sugerencias-reorden/generar", "POST"), refrescar))}</div>
      <div style={{ display: "flex", gap: 20, flexWrap: "wrap" }}>{kpi("Sugerencias Pendientes", st.datos.total_pendientes ?? 0)}{kpi("Inversión Sugerida", num(st.datos.costo_total_sugerido))}{kpi("Procesadas", st.datos.total_procesadas ?? 0)}{kpi("Stock = 0", datos.filter((s) => Number(s.stock_actual) === 0).length)}</div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {[["PENDIENTE", "Pendientes"], ["PROCESADA", "Procesadas"], ["RECHAZADA", "Rechazadas"], ["TODAS", "Todas"]].map(([v, t]) => <button key={v} type="button" onClick={() => setEstado(v)} style={estado === v ? btn("#6c757d") : { ...btn("#fff"), color: "#333", border: "1px solid #ccc" }}>{t}</button>)}
        {boton("#6c757d", "Limpiar", () => setEstado("PENDIENTE"))}
      </div>
      {error && <div style={{ color: "#c62828" }}>{error}</div>}
      <Tabla cols={cols} filas={datos} informe={{ titulo: "Sugerencias de reorden", resumen: { "Estado": estado } }} />
      {aceptar && <Modal titulo="Aceptar Sugerencia" onClose={() => setAceptar(null)}><form onSubmit={enviarAceptar}>
        <p><strong>Producto:</strong> {aceptar.nombre}</p>
        <Campo label="Cantidad" req><input type="number" min={1} autoFocus required style={input} value={aceptar.cantidad} onChange={(e) => setAceptar({ ...aceptar, cantidad: e.target.value })} /></Campo>
        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>{boton("#6c757d", "Cancelar", () => setAceptar(null))}<button type="submit" disabled={enviando} style={btn("#28a745")}>Aceptar</button></div>
      </form></Modal>}
    </Pagina>
  );
}
