"use client";
import { useCallback, useEffect, useState } from "react";

// Port de modals/producto-editar.blade.php. Reutilizable: <ProductoEditarModal productoId={id} abierto puedeEditar onCerrar onGuardado />.
// Catálogos desde /api/catalogos/{tipo}; el producto desde GET/PUT /api/productos/{id}.
type Opt = { id: number; nombre: string; estado?: string | null };
type Sub = Opt & { idCategoria?: number; id_categoria?: number };
type Form = Record<string, string | boolean>;
const VACIO: Form = {
  codigo: "", Cod_barrras: "", Nombre_comercial: "", Nombre_generico: "", id_forma_farmaceutica: "", Concentracion: "", Accion_terapeutica: "", Presentacion: "",
  id_laboratorio: "", id_marca: "", id_categoria: "", id_subcategoria: "", id_unidad_medida: "", registro_sanitario: "",
  Control_inventario: false, Receta_medica: false, Favorito: false, Medicamento_controlado: false, Solo_compra: false, mostrar_en_tienda: true,
  Precio_compra: "", Margen_utilidad: "", Precio_venta: "", Cantidad_minima_inventario: "", Cantidad_maxima_inventario: "", tiempo_sin_movimiento: "", Alerta_caducidad_dias: "", codigo_producto_sin: "",
};
type Sin = { codigo_producto: string | number; descripcion_producto: string };
const NUEVOS = { formafarmaceutica: ["id_forma_farmaceutica", "forma farmacéutica"], laboratorio: ["id_laboratorio", "laboratorio"], marca: ["id_marca", "marca"], categoria: ["id_categoria", "categoría"], subcategoria: ["id_subcategoria", "subcategoría"] } as const;
type TipoNuevo = keyof typeof NUEVOS;
// Los inactivos no se ofrecen; el que ya tiene el producto se conserva para no borrarlo al guardar.
const vigentes = (opts: Opt[], actual: string) => opts.filter((o) => ["ACTIVO", "1"].includes(String(o.estado ?? "ACTIVO")) || String(o.id) === actual);
const s = (v: unknown) => (v === null || v === undefined ? "" : String(v));
const lista = async (tipo: string): Promise<Opt[]> => { try { const r = await fetch(`/api/catalogos/${tipo}`); const j = await r.json(); return Array.isArray(j) ? j : []; } catch { return []; } };

export default function ProductoEditarModal({ productoId, abierto, puedeEditar, nuevo, onCerrar, onGuardado }: {
  productoId: number | null; abierto: boolean; puedeEditar: boolean; nuevo?: boolean; onCerrar: () => void; onGuardado?: () => void;
}) {
  const [cat, setCat] = useState<{ lab: Opt[]; marca: Opt[]; categoria: Opt[]; forma: Opt[]; unidad: Opt[]; sub: Sub[] }>({ lab: [], marca: [], categoria: [], forma: [], unidad: [], sub: [] });
  const [f, setF] = useState<Form>(VACIO);
  const [tab, setTab] = useState<"general" | "precios" | "reglas">("general");
  const [msg, setMsg] = useState<{ t: string; c: string } | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [listo, setListo] = useState(false); // sin los datos cargados no se guarda: un formulario vacío pisaría el producto
  const [sins, setSins] = useState<Sin[]>([]);
  const [buscaSin, setBuscaSin] = useState("");
  const [alta, setAlta] = useState<{ tipo: TipoNuevo; nombre: string; error: string } | null>(null);

  useEffect(() => {
    if (!abierto) return;
    const t = setTimeout(async () => {
      try { const j = await (await fetch(`/api/siat/productos-servicios?buscar=${encodeURIComponent(buscaSin)}`)).json(); setSins(Array.isArray(j.data) ? j.data : []); } catch { setSins([]); }
    }, 300);
    return () => clearTimeout(t);
  }, [abierto, buscaSin]);

  useEffect(() => {
    if (!abierto || cat.lab.length) return;
    Promise.all(["laboratorio", "marca", "categoria", "formafarmaceutica", "unidadmedida", "subcategoria"].map(lista))
      .then(([lab, marca, categoria, forma, unidad, sub]) => setCat({ lab, marca, categoria, forma, unidad, sub: sub as Sub[] }));
  }, [abierto, cat.lab.length]);

  const cargar = useCallback(async (id: number, subs: Sub[]) => {
    setMsg({ t: "Cargando datos...", c: "#888" });
    setListo(false);
    try {
      const r = await fetch(`/api/productos/${id}`); const p = await r.json();
      if (!r.ok) throw new Error(p.message);
      const sub = subs.find((x) => x.id === p.idSubcategoria);
      setF({
        ...VACIO, codigo: s(p.codigo), Cod_barrras: s(p.codBarras), Nombre_comercial: s(p.nombreComercial), Nombre_generico: s(p.nombreGenerico), Concentracion: s(p.concentracion),
        Accion_terapeutica: s(p.accionTerapeutica || p.accion_terapeutica_texto), Presentacion: s(p.presentacion), registro_sanitario: s(p.registroSanitario),
        id_forma_farmaceutica: s(p.idFormaFarmaceutica), id_laboratorio: s(p.idLaboratorio), id_marca: s(p.idMarca), id_unidad_medida: s(p.idUnidadMedida),
        id_subcategoria: s(p.idSubcategoria), id_categoria: s(sub?.idCategoria ?? sub?.id_categoria ?? p.idCategoria),
        Control_inventario: !!p.controlInventario, Receta_medica: !!p.recetaMedica, Favorito: !!p.favorito, Medicamento_controlado: !!p.medicamentoControlado,
        Solo_compra: !!p.soloCompra, mostrar_en_tienda: p.mostrarEnTienda !== false && p.mostrarEnTienda !== null,
        Precio_compra: s(p.precioCompra), Margen_utilidad: s(p.margenUtilidad), Precio_venta: s(p.precioVenta),
        Cantidad_minima_inventario: s(p.cantMinInventario), Cantidad_maxima_inventario: s(p.cantMaxInventario), tiempo_sin_movimiento: s(p.tiempoSinMovimiento), Alerta_caducidad_dias: s(p.alertaCaducidadDias), codigo_producto_sin: s(p.codigoProductoSin),
      });
      setMsg(null); setListo(true);
    } catch { setMsg({ t: "Error al cargar datos del producto.", c: "red" }); }
  }, []);

  useEffect(() => {
    if (!abierto) return;
    setTab("general"); setF(VACIO); setMsg(null); setAlta(null); setBuscaSin(""); setListo(!!nuevo);
    if (nuevo) return;
    if (!productoId) { setMsg({ t: "No se pudo determinar el producto seleccionado.", c: "red" }); return; }
    // las subcategorías (con su categoría) hacen falta para preseleccionar la categoría
    lista("subcategoria").then((subs) => cargar(productoId, subs as Sub[]));
  }, [abierto, productoId, nuevo, cargar]);

  if (!abierto) return null;
  const set = (k: string, v: string | boolean) => setF((x) => ({ ...x, [k]: v }));
  function precios(src: "compra" | "margen" | "venta", k: string, v: string) {
    const n = { ...f, [k]: v } as Form;
    const compra = parseFloat(String(n.Precio_compra)) || 0, margen = parseFloat(String(n.Margen_utilidad)), venta = parseFloat(String(n.Precio_venta));
    if (src === "margen") n.Precio_venta = (compra + (compra * (isNaN(margen) ? 0 : margen)) / 100).toFixed(2);
    else if (src === "venta") { if (compra > 0 && !isNaN(venta)) n.Margen_utilidad = (((venta - compra) / compra) * 100).toFixed(2); }
    else if (!isNaN(margen)) n.Precio_venta = (compra + (compra * (margen || 0)) / 100).toFixed(2);
    setF(n);
  }
  async function guardar() {
    if (!puedeEditar) { alert("No tienes permiso para editar productos."); return; }
    if (!listo || guardando) return;
    const err: string[] = [];
    if (!String(f.codigo).trim()) err.push("Código es obligatorio");
    if (!String(f.Nombre_comercial).trim()) err.push("Nombre Comercial es obligatorio");
    if (!f.id_laboratorio && !f.id_marca) err.push("Elija Laboratorio o Marca (al menos uno)");
    if (!f.Precio_compra) err.push("Precio de Compra es obligatorio");
    if (!f.Margen_utilidad) err.push("Margen de Utilidad es obligatorio");
    if (!f.Precio_venta) err.push("Precio de Venta es obligatorio");
    if (err.length) { setMsg({ t: err.join(" · "), c: "red" }); return; }
    if (!nuevo && !productoId) { setMsg({ t: "ID de producto no encontrado.", c: "red" }); return; }
    setGuardando(true); setMsg({ t: "Guardando...", c: "#666" });
    try {
      const r = await fetch(nuevo ? "/api/productos" : `/api/productos/${productoId}`, { method: nuevo ? "POST" : "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(f) });
      const d = await r.json().catch(() => ({}));
      if (r.ok && (d.success !== false)) {
        setMsg({ t: nuevo ? "¡Producto guardado correctamente!" : "¡Producto actualizado correctamente!", c: "green" });
        setTimeout(() => { onCerrar(); onGuardado?.(); setGuardando(false); }, 1200);
      } else { setMsg({ t: "Error: " + (d.message || "Verifica los datos"), c: "red" }); setGuardando(false); }
    } catch { setMsg({ t: "Error de conexión al guardar.", c: "red" }); setGuardando(false); }
  }
  async function crearElemento(e: React.FormEvent) {
    e.preventDefault(); e.stopPropagation(); if (!alta) return;
    const { tipo, nombre } = alta;
    try {
      const r = await fetch(`/api/catalogos/${tipo}`, { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nombre, estado: "ACTIVO", mostrar_en_tienda: 1, id_categoria: f.id_categoria || undefined }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || d.success === false) throw new Error(d.message || d.error || "No se pudo guardar");
      const items = await lista(tipo);
      const creado = items.filter((x) => x.nombre.trim().toUpperCase() === nombre.trim().toUpperCase()).sort((a, b) => b.id - a.id)[0];
      const clave = ({ formafarmaceutica: "forma", laboratorio: "lab", marca: "marca", categoria: "categoria", subcategoria: "sub" } as const)[tipo];
      setCat((c) => ({ ...c, [clave]: items }));
      if (creado) setF((x) => ({ ...x, [NUEVOS[tipo][0]]: String(creado.id), ...(tipo === "categoria" ? { id_subcategoria: "" } : {}) }));
      setAlta(null);
    } catch (er) { setAlta({ tipo, nombre, error: (er as Error).message }); }
  }
  const mas = (tipo: TipoNuevo) => puedeEditar && <button type="button" className="pedit-add" title={`Agregar ${NUEVOS[tipo][1]}`} aria-label={`Agregar ${NUEVOS[tipo][1]}`}
    onClick={() => (tipo === "subcategoria" && !f.id_categoria ? setMsg({ t: "Seleccione primero una categoría.", c: "red" }) : setAlta({ tipo, nombre: "", error: "" }))}>+</button>;
  const subsDeCat = cat.sub.filter((x) => String(x.idCategoria ?? x.id_categoria) === f.id_categoria);
  const campo = (k: string, label: string, o: { tipo?: string; req?: boolean; full?: boolean; ph?: string; max?: number; paso?: string; on?: (v: string) => void } = {}) => (
    <div className={"pedit-field" + (o.full ? " full" : "")}><label>{label}{o.req && <span style={{ color: "red" }}> *</span>}</label>
      <input type={o.tipo ?? "text"} step={o.tipo === "number" ? (o.paso ?? "0.01") : undefined} maxLength={o.tipo === "number" ? undefined : (o.max ?? 255)} min={o.tipo === "number" ? 0 : undefined} placeholder={o.ph} value={String(f[k])}
        style={o.req && !f[k] && msg?.c === "red" ? { borderColor: "red" } : undefined} onChange={(e) => (o.on ? o.on(e.target.value) : set(k, e.target.value))} /></div>);
  const sel = (k: string, label: string, opts: Opt[], on?: (v: string) => void, vacio = "Seleccione...", add?: TipoNuevo, req?: boolean) => (
    <div className="pedit-field"><label>{label}{req && <span style={{ color: "red" }}> *</span>}</label><div className="pedit-sel"><select value={String(f[k])} onChange={(e) => (on ? on(e.target.value) : set(k, e.target.value))}>
      <option value="">{vacio}</option>{vigentes(opts, String(f[k])).map((o) => <option key={o.id} value={o.id}>{o.nombre}</option>)}</select>{add && mas(add)}</div></div>);
  const cb = (k: string, label: string) => <label><input type="checkbox" checked={!!f[k]} onChange={(e) => set(k, e.target.checked)} /> {label}</label>;

  return (
    <div className="pedit-overlay open" onClick={(e) => { if (e.target === e.currentTarget) onCerrar(); }}>
      <style>{CSS}</style>
      <div className="pedit-box">
        <div className="pedit-header"><h3><i className="fas fa-box" /> <span>{nuevo ? "Crear Producto" : puedeEditar ? "Editar Producto" : "Ver Producto"}</span></h3>
          <button aria-label="Cerrar" className="pedit-close" onClick={onCerrar}><i className="fa-solid fa-xmark" aria-hidden="true" /></button></div>
        <div className="pedit-tabs">
          {([["general", "Información General"], ["precios", "Precios y Costos"], ["reglas", "Reglas y Parámetros"]] as const).map(([k, t]) =>
            <button key={k} type="button" className={"pedit-tab" + (tab === k ? " active" : "")} onClick={() => setTab(k)}>{t}</button>)}
        </div>
        {tab === "general" && <div className="pedit-tab-pane active"><div className="pedit-grid">
          {campo("codigo", "Código", { req: true, max: 25 })}{campo("Cod_barrras", "Código de Barras", { max: 45 })}
          {campo("Nombre_comercial", "Nombre Comercial", { req: true, full: true })}{campo("Nombre_generico", "Nombre Genérico", { full: true })}
          {sel("id_forma_farmaceutica", "Forma Farmacéutica", cat.forma, undefined, undefined, "formafarmaceutica")}{campo("Concentracion", "Concentración")}
          {campo("Accion_terapeutica", "Acción Terapéutica", { ph: "Ej: Antibiótico, Analgésico, Antiinflamatorio..." })}{campo("Presentacion", "Presentación")}
          <div className="pedit-field full"><label>Código de Producto SIN (Impuestos)</label><div className="pedit-sel">
            <input placeholder="Buscar por nombre o código..." value={buscaSin} onChange={(e) => setBuscaSin(e.target.value)} />
            <select value={String(f.codigo_producto_sin)} onChange={(e) => set("codigo_producto_sin", e.target.value)}><option value="">Seleccione...</option>
              {!!f.codigo_producto_sin && !sins.some((x) => String(x.codigo_producto) === f.codigo_producto_sin) && <option value={String(f.codigo_producto_sin)}>{String(f.codigo_producto_sin)}</option>}
              {sins.map((x, i) => <option key={i} value={String(x.codigo_producto)}>{x.codigo_producto} — {x.descripcion_producto}</option>)}</select></div></div>
          {sel("id_laboratorio", "Laboratorio", cat.lab, undefined, undefined, "laboratorio", true)}{sel("id_marca", "Marca", cat.marca, undefined, undefined, "marca", true)}
          <div className="pedit-field full" style={{ fontSize: ".76rem", color: "#777", marginTop: -6 }}>* Laboratorio y Marca: basta con elegir uno de los dos.</div>
          {sel("id_categoria", "Categoría", cat.categoria, (v) => setF((x) => ({ ...x, id_categoria: v, id_subcategoria: "" })), undefined, "categoria")}
          {sel("id_subcategoria", "Sub Categoría", subsDeCat, undefined, f.id_categoria ? "Seleccione..." : "Seleccione una categoría primero", "subcategoria")}
          {sel("id_unidad_medida", "Unidad de Medida", cat.unidad)}{campo("registro_sanitario", "Registro Sanitario")}
          <div className="pedit-field full"><div className="pedit-cb-grid">{cb("Control_inventario", "Control Inventario")}{cb("Receta_medica", "Requiere Receta")}{cb("Favorito", "Favorito")}
            {cb("Medicamento_controlado", "Controlado")}{cb("Solo_compra", "Solo Compra")}{cb("mostrar_en_tienda", "Mostrar en Tienda")}</div></div>
        </div></div>}
        {tab === "precios" && <div className="pedit-tab-pane active"><div className="pedit-grid">
          {campo("Precio_compra", "Precio de Compra", { tipo: "number", req: true, on: (v) => precios("compra", "Precio_compra", v) })}
          {campo("Margen_utilidad", "Margen de Utilidad (%)", { tipo: "number", req: true, on: (v) => precios("margen", "Margen_utilidad", v) })}
          {campo("Precio_venta", "Precio de Venta Final", { tipo: "number", req: true, full: true, on: (v) => precios("venta", "Precio_venta", v) })}
        </div></div>}
        {tab === "reglas" && <div className="pedit-tab-pane active"><div className="pedit-grid">
          {campo("Cantidad_minima_inventario", "Stock Mínimo", { tipo: "number", paso: "1" })}{campo("Cantidad_maxima_inventario", "Stock Máximo", { tipo: "number", paso: "1" })}
          {campo("tiempo_sin_movimiento", "Tiempo sin Movimiento (días)", { tipo: "number", paso: "1" })}{campo("Alerta_caducidad_dias", "Alerta Caducidad (días)", { tipo: "number", paso: "1" })}
        </div></div>}
        {msg && <div className="pedit-msg" style={{ color: msg.c }}>{msg.t}</div>}
        <div className="pedit-actions">
          {puedeEditar
            ? <button type="button" className="pedit-btn-save" disabled={guardando || !listo} onClick={guardar}><i className="fas fa-check" /> {nuevo ? "Guardar" : "Guardar cambios"}</button>
            : <span className="pedit-permiso-aviso"><i className="fas fa-lock" /> Solo lectura — sin permiso de edición de productos</span>}
          <button type="button" className="pedit-btn-cancel" onClick={onCerrar}>Cancelar</button>
        </div>
      </div>
      {alta && <div className="pedit-sub" onClick={(e) => e.target === e.currentTarget && setAlta(null)}>
        <form onSubmit={crearElemento}>
          <h4>Agregar {NUEVOS[alta.tipo][1]}</h4>
          <div className="pedit-field"><label>Nombre</label><input autoFocus required value={alta.nombre} onChange={(e) => setAlta({ ...alta, nombre: e.target.value })} /></div>
          {alta.error && <div style={{ color: "red", fontSize: ".83rem", marginTop: 6 }}>{alta.error}</div>}
          <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 12 }}>
            <button type="button" className="pedit-btn-cancel" onClick={() => setAlta(null)}>Cancelar</button><button type="submit" className="pedit-btn-save">Guardar</button></div>
        </form>
      </div>}
    </div>
  );
}

const CSS = `.pedit-sel{display:flex;gap:6px}.pedit-add{border:1px solid #4aa8a2;background:#fff;color:#3b8f8a;border-radius:5px;padding:0 12px;cursor:pointer;font-weight:700}.pedit-sub{position:fixed;inset:0;background:rgba(0,0,0,.4);z-index:9100;display:flex;align-items:center;justify-content:center}.pedit-sub form{background:#fff;border-radius:10px;padding:18px 20px;width:min(380px,92vw)}.pedit-sub h4{margin:0 0 10px}
.pedit-overlay{position:fixed;inset:0;background:rgba(0,0,0,.5);z-index:9000;display:flex;align-items:center;justify-content:center}
.pedit-box{background:#fff;border-radius:10px;width:min(780px,96vw);max-height:90vh;overflow-y:auto;box-shadow:0 8px 40px rgba(0,0,0,.25);font-family:'Segoe UI',Arial,sans-serif}
.pedit-header{display:flex;align-items:center;justify-content:space-between;padding:14px 20px;border-bottom:1px solid #e5e7eb;background:linear-gradient(135deg,#3b8f8a,#4aa8a2);border-radius:10px 10px 0 0}
.pedit-header h3{color:#fff;font-size:1rem;margin:0;display:flex;align-items:center;gap:8px}.pedit-close{background:none;border:none;color:#fff;font-size:1.4rem;cursor:pointer;opacity:.8}.pedit-close:hover{opacity:1}
.pedit-tabs{display:flex;border-bottom:2px solid #e5e7eb;background:#f8f9fa}
.pedit-tab{padding:10px 18px;font-size:.85rem;font-weight:600;border:none;background:none;cursor:pointer;color:#666;border-bottom:2px solid transparent;margin-bottom:-2px}.pedit-tab.active{color:#3b8f8a;border-bottom-color:#4aa8a2}
.pedit-tab-pane{padding:16px 20px}.pedit-grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}.pedit-grid .full{grid-column:1/-1}
.pedit-field label{font-size:.8rem;font-weight:600;color:#444;margin-bottom:3px;display:block}
.pedit-field input,.pedit-field select{width:100%;padding:7px 10px;border:1px solid #ccc;border-radius:5px;font-size:.87rem;outline:none;box-sizing:border-box}
.pedit-field input:focus,.pedit-field select:focus{border-color:#4aa8a2;box-shadow:0 0 0 2px rgba(95,181,181,.15)}
.pedit-cb-grid{display:flex;flex-wrap:wrap;gap:10px 20px;margin-top:4px}.pedit-cb-grid label{display:flex;align-items:center;gap:5px;font-size:.83rem;cursor:pointer}
.pedit-actions{display:flex;align-items:center;gap:10px;padding:12px 20px;border-top:1px solid #e5e7eb;background:#f8f9fa;border-radius:0 0 10px 10px}
.pedit-btn-save{background:#4aa8a2;color:#fff;border:none;padding:9px 22px;border-radius:5px;font-weight:600;cursor:pointer;font-size:.9rem}.pedit-btn-save:hover{background:#3b8f8a}.pedit-btn-save:disabled{background:#aaa;cursor:not-allowed}
.pedit-btn-cancel{background:#6c757d;color:#fff;border:none;padding:9px 18px;border-radius:5px;cursor:pointer;font-size:.9rem}.pedit-msg{padding:6px 20px;font-size:.83rem}
.pedit-permiso-aviso{display:inline-flex;align-items:center;gap:6px;font-size:.82rem;color:#856404;background:#fff3cd;border:1px solid #ffc107;border-radius:4px;padding:5px 12px}
@media screen and (max-width:767.98px){.pedit-box{width:100vw;max-height:100vh;border-radius:0}.pedit-grid{grid-template-columns:1fr}.pedit-tabs{overflow-x:auto}.pedit-tab{white-space:nowrap;padding:10px 12px}.pedit-tab-pane{padding:12px}.pedit-field input,.pedit-field select{font-size:16px;min-height:40px}.pedit-actions{flex-wrap:wrap;padding:12px}.pedit-header,.pedit-actions{border-radius:0}}
@media screen and (min-width:768px) and (max-width:1023.98px){.pedit-box{max-height:94vh}}`;
