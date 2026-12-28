"use client";
// Port de inventario/ingresos.blade.php e inventario/salidas.blade.php: documento de varios productos + panel lateral.
import { useEffect, useRef, useState } from "react";
import PrintFormatSelector from "@/components/comunes/PrintFormatSelector";
import ProductoEditarModal from "@/components/comunes/ProductoEditarModal";
import { api, btn, input, notificar, Pagina, useApi, enviarUnaVez } from "./ui";
import BotonesExportar from "@/components/comunes/BotonesExportar";
import { boton, imprimirLista, MenuContextual, MenuOpciones } from "./util";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Linea = { id: number; nombre: string; cantidad: string; compra: number; venta: number; existencia: number; idLote: string; lote: string; vence: string };
type Prod = { id: number; nombre: string; marca: string; barras: string; codigo: string; compra: number; venta: number; existencia: number };

const MOTIVOS_INGRESO: [string, string][] = [["ajuste", "Ajuste"], ["devolucion_proveedor", "Devolución"], ["donacion", "Donación"], ["merma", "Merma"]];
// El historial de ingresos también trae compras, traspasos, anulaciones…: sus motivos no están en la lista de registro.
const OTROS_MOTIVOS: Record<string, string> = { anulacion_venta: "Anulación de venta", "devolucion cliente": "Devolución de cliente" };
const nombreMotivo = (m: string) => MOTIVOS_INGRESO.find(([v]) => v === m)?.[1] ?? OTROS_MOTIVOS[m] ?? m.replace(/_/g, " ");
// Tipo de documento de salida → motivo que entiende el servidor.
const TIPOS_SALIDA: Record<string, string> = { Venta: "venta", "Devolución": "ajuste", Ajuste: "ajuste", Baja: "descarte", Merma: "merma", "Producción": "venta", "Transformación": "ajuste", Vencimiento: "descarte" };
const iso = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const hace = (dias: number) => { const d = new Date(); d.setDate(d.getDate() - dias); return iso(d); };
const bs = (v: number) => v.toFixed(2);
// La base guarda created_at en UTC; se muestra en hora de Bolivia.
const local = (s: unknown) => { const t = String(s ?? "").replace(" ", "T"); const d = new Date(/(Z|[+-]\d\d(:?\d\d)?)$/.test(t) ? t.replace(/([+-]\d\d)$/, "$1:00") : `${t}Z`); return Number.isNaN(d.getTime()) ? String(s ?? "") : d.toLocaleString("sv-SE", { timeZone: "America/La_Paz" }).slice(0, 16); };
const celda = { borderBottom: "1px solid #eee", padding: "6px 8px", textAlign: "left" as const, whiteSpace: "nowrap" as const };
const campo = { ...input, padding: "5px 8px", fontSize: "0.9rem" };

export default function Documento({ tipo }: { tipo: "INGRESO" | "SALIDA" }) {
  const ingreso = tipo === "INGRESO";
  const [motivo, setMotivo] = useState(ingreso ? "ajuste" : "Venta");
  const [fecha, setFecha] = useState(iso());
  const [nro, setNro] = useState("");
  const [glosa, setGlosa] = useState("");
  const [lineas, setLineas] = useState<Linea[]>([]);
  const [lectura, setLectura] = useState(false); // documento del historial: solo se consulta e imprime
  const [guardando, setGuardando] = useState(false);
  const [panel, setPanel] = useState(true);
  const [pest, setPest] = useState<"productos" | "historial">(ingreso ? "productos" : "historial");
  const [formato, setFormato] = useState(false);
  const [menu, setMenu] = useState<{ x: number; y: number; id: number } | null>(null);
  const [editar, setEditar] = useState<number | null>(null);
  const barras = useRef<HTMLInputElement>(null);

  const prods = useApi<Prod[]>("/api/productos", (j) => j.productosData.filter((r: any[]) => ["ACTIVO", "1"].includes(String(r[24]).toUpperCase())).map((r: any[]) => ({
    id: r[0], codigo: String(r[1] ?? ""), nombre: String(r[2] ?? ""), marca: String(r[10] ?? ""), barras: String(r[14] ?? ""), compra: Number(r[18] || 0), venta: Number(r[20] || 0), existencia: Number(r[27] || 0) })), []);
  const [columna, setColumna] = useState<"nombre" | "marca" | "barras">("nombre");
  const [q, setQ] = useState("");
  const [lotes, setLotes] = useState<Record<number, any[]>>({});

  const [periodo, setPeriodo] = useState("mes");
  const [desde, setDesde] = useState(""); const [hasta, setHasta] = useState("");
  const [fMotivo, setFMotivo] = useState(""); const [busca, setBusca] = useState("");
  const rango = ingreso || periodo === "personalizado" ? [desde, hasta]
    : periodo === "hoy" ? [iso(), iso()] : periodo === "ayer" ? [hace(1), hace(1)] : periodo === "semana" ? [hace(6), iso()] : [iso().slice(0, 8) + "01", iso()];
  const hist = useApi<any[]>(`/api/movimientos-inventario/${ingreso ? "ingresos" : "salidas"}?fecha_inicio=${rango[0]}&fecha_fin=${rango[1]}&motivo=${ingreso ? fMotivo : ""}${ingreso ? "" : "&agrupar=1"}`, (j) => j.data, []);

  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "F9") { e.preventDefault(); barras.current?.focus(); } };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, []);

  const cambiar = (id: number, v: Partial<Linea>) => setLineas((l) => l.map((x) => (x.id === id ? { ...x, ...v } : x)));
  async function cargarLotes(id: number) {
    try {
      const j = await api(ingreso ? `/api/lotes/buscar/autocomplete?id_producto=${id}` : `/api/lotes-disponibles/${id}?vencidos=1`);
      setLotes((l) => ({ ...l, [id]: Array.isArray(j) ? j : j.data ?? j.lotes ?? [] }));
    } catch { setLotes((l) => ({ ...l, [id]: [] })); }
  }
  function agregar(p: Prod) {
    if (guardando) return;
    const base = lectura ? [] : lineas;
    if (lectura) nuevo();
    const ya = base.find((x) => x.id === p.id);
    if (ya) return setLineas(base.map((x) => (x.id === p.id ? { ...x, cantidad: String(Number(x.cantidad || 0) + 1) } : x)));
    setLineas([...base, { id: p.id, nombre: p.nombre, cantidad: "1", compra: p.compra, venta: p.venta, existencia: p.existencia, idLote: "", lote: "", vence: "" }]);
    void cargarLotes(p.id);
  }
  function porCodigo(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key !== "Enter") return;
    const c = e.currentTarget.value.trim();
    const p = c ? prods.datos.find((x) => x.barras === c) ?? prods.datos.find((x) => x.codigo === c) : undefined;
    if (!p) return notificar("No se encontró un producto con ese código.", true);
    agregar(p); e.currentTarget.value = "";
  }
  function nuevo() { setLineas([]); setLectura(false); setMotivo(ingreso ? "ajuste" : "Venta"); setFecha(iso()); setNro(""); setGlosa(""); }

  // El servidor no descarta «automático»: hay que indicar de qué lote sale.
  const exigeLote = !ingreso && ["descarte", "merma"].includes(TIPOS_SALIDA[motivo]);

  async function guardar() {
    if (guardando || lectura) return;
    if (!lineas.length) return notificar("Agrega al menos un producto a la tabla", true);
    const mala = lineas.find((l) => !/^\d+$/.test(l.cantidad) || Number(l.cantidad) < 1);
    if (mala) return notificar(`Cantidad no válida: ${mala.nombre}`, true);
    if (exigeLote) { const sl = lineas.find((l) => !l.idLote); if (sl) return notificar(`${sl.nombre}: en bajas, mermas y vencimientos elija el lote (o SIN LOTE).`, true); }
    if (ingreso) { const sl = lineas.find((l) => !l.vence); if (sl) return notificar(`${sl.nombre}: todo ingreso requiere lote con fecha de vencimiento (no se admite stock sin lote).`, true); }
    if (ingreso && lineas.some((l) => l.vence && !(l.lote || nro.trim()))) return notificar("Hay productos con fecha de vencimiento: elija un lote, indique el número en «Nro. Documento», o quite el vencimiento.", true);
    setGuardando(true);
    try {
      if (ingreso) {
        // Todo el documento va en una sola petición: se registra completo o no se registra.
        await enviarUnaVez("/api/movimientos-inventario/ingreso", lineas.map((l) => ({ id_producto: l.id, cantidad: Number(l.cantidad), motivo, numero_lote: l.vence ? l.lote || nro.trim() : null,
          fecha_vencimiento: l.vence || null, fecha: fecha || null, observacion: glosa || null, documento_referencia: nro.trim() || null })));
        notificar(lineas.length === 1 ? "Se guardó 1 producto correctamente" : `Se guardaron los ${lineas.length} productos correctamente`);
        nuevo();
      } else {
        // Todo el documento va en una sola petición: se registra completo o no se registra.
        // El número automático lo pone el servidor; «Nro. Documento» además autoriza los controlados.
        const j = await enviarUnaVez("/api/movimientos-inventario/salida", lineas.map((l) => ({ id_producto: l.id, cantidad: Number(l.cantidad), motivo: TIPOS_SALIDA[motivo], tipo_documento: motivo,
          documento_referencia: nro.trim() || null, documento_autorizacion: nro.trim() || null, fecha: fecha || null, observacion: glosa || null, id_lote: l.idLote && l.idLote !== "SIN" ? Number(l.idLote) : null, sin_lote: l.idLote === "SIN" })));
        notificar(`Salida ${(j.data ?? j).documento} registrada con ${lineas.length} productos`);
        nuevo();
      }
    } catch (e) { notificar((e as Error).message, true); }
    finally { setGuardando(false); void prods.cargar(); void hist.cargar(); }
  }

  async function abrir(m: any) {
    try {
      if (ingreso) {
        const j = await api(`/api/movimientos-inventario/${m.id}/ingreso-completo`);
        const d = j.data ?? j;
        setMotivo(d.motivo); setFecha(d.fecha_documento ?? local(d.created_at).slice(0, 10)); setNro(m.documento_referencia ?? ""); setGlosa(d.observacion ?? "");
        setLineas(d.detalles.map((x: any) => ({ id: x.id_producto, nombre: x.nombre_comercial, cantidad: String(x.cantidad), compra: Number(x.precio_unitario || 0),
          venta: Number(x.precio_venta || 0), existencia: x.existencia, idLote: "", lote: x.numero_lote ?? "", vence: String(x.fecha_vencimiento ?? "").slice(0, 10) })));
      } else {
        const uno = await api(`/api/movimientos-inventario/${m.id}`);
        let movs = [uno];
        if (m.documento_referencia) {
          const j = await api(`/api/movimientos-inventario/salidas?documento=${encodeURIComponent(m.documento_referencia)}&motivo=${encodeURIComponent(m.motivo ?? "")}`);
          // Mismo día que el documento abierto (un número reutilizado otro día es otra salida), en el orden de registro.
          const delDia = j.data.filter((x: any) => local(x.created_at).slice(0, 10) === local(m.created_at).slice(0, 10)).sort((a: any, b: any) => a.id - b.id);
          if (delDia.length) movs = delDia;
        }
        setMotivo(TIPOS_SALIDA[uno.tipo_documento] ? uno.tipo_documento : Object.keys(TIPOS_SALIDA).find((t) => TIPOS_SALIDA[t] === m.motivo) ?? "Venta"); setFecha(m.fecha_documento ?? local(m.created_at).slice(0, 10)); setNro(m.documento_referencia ?? ""); setGlosa(m.observacion ?? "");
        setLineas(movs.map((x: any) => { const p = prods.datos.find((y) => y.id === x.id_producto); return { id: x.id_producto, nombre: x.producto?.Nombre_comercial ?? "", cantidad: String(x.cantidad), compra: p?.compra ?? 0, venta: p?.venta ?? 0, existencia: p?.existencia ?? 0, idLote: "", lote: x.lotes_usados ?? x.numero_lote ?? x.lote?.numero_lote ?? "SIN LOTE", vence: "" }; }));
      }
      setLectura(true);
    } catch (e) { notificar((e as Error).message, true); }
  }

  const totCant = lineas.reduce((a, l) => a + Number(l.cantidad || 0), 0);
  const totCompra = lineas.reduce((a, l) => a + Number(l.cantidad || 0) * l.compra, 0);
  const totVenta = lineas.reduce((a, l) => a + Number(l.cantidad || 0) * l.venta, 0);
  const imprimir = () => (lineas.length ? setFormato(true) : notificar(`No hay productos en ${ingreso ? "el ingreso" : "la salida"} para imprimir.`, true));
  const etiqueta = ingreso ? nombreMotivo(motivo) : motivo;
  const lista = prods.datos.filter((p) => !q || p[columna].toLowerCase().includes(q.toLowerCase())).slice(0, 100);
  const filasHist = hist.datos.filter((m) => !busca || JSON.stringify([m.motivo, m.observacion, m.documento_referencia, m.tipo_documento, m.productos_info]).toLowerCase().includes(busca.toLowerCase()));
  const pestana = (k: "productos" | "historial", t: string) => <button type="button" onClick={() => setPest(k)} style={{ padding: "8px 14px", background: "none", border: "none", borderBottom: pest === k ? "3px solid var(--primary, #0d6efd)" : "3px solid transparent", fontWeight: 600, cursor: "pointer" }}>{t}</button>;

  return (
    <Pagina>
      <div className={ingreso ? "mv-ing" : "mv-sal"} style={{ display: "flex", gap: 16, flexWrap: "wrap", alignItems: "flex-start" }}>
        <section style={{ flex: "3 1 520px", minWidth: 0, display: "flex", flexDirection: "column", gap: 10 }}>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "flex-end" }}>
            <label>{ingreso ? "Motivo Ingreso" : "Tipo Documento"}<select disabled={lectura} style={{ ...campo, display: "block", width: 180 }} value={motivo} onChange={(e) => setMotivo(e.target.value)}>
              {ingreso ? MOTIVOS_INGRESO.map(([v, t]) => <option key={v} value={v}>{t}</option>) : Object.keys(TIPOS_SALIDA).map((t) => <option key={t}>{t}</option>)}
              {ingreso && !MOTIVOS_INGRESO.some(([v]) => v === motivo) && <option value={motivo}>{nombreMotivo(motivo)}</option>}</select></label>
            <label>Fecha<input type="date" disabled={lectura} style={{ ...campo, display: "block", width: 160 }} value={fecha} onChange={(e) => setFecha(e.target.value)} /></label>
            <label>T.C.<input readOnly style={{ ...campo, display: "block", width: 70 }} value="6.96" /></label>
            <label title={ingreso ? "Sirve de número de lote cuando la línea no lo indica" : "Obligatorio para medicamentos controlados"}>Nro. Documento<input disabled={lectura} placeholder={ingreso ? "" : "Auto"} style={{ ...campo, display: "block", width: 180 }} value={nro} onChange={(e) => setNro(e.target.value)} /></label>
            <label style={{ flex: 1, minWidth: 200 }}>Glosa / Observación<input disabled={lectura} style={{ ...campo, display: "block" }} value={glosa} onChange={(e) => setGlosa(e.target.value)} /></label>
          </div>
          <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
            <input ref={barras} placeholder="Código de barras... (F9)" style={{ ...campo, flex: 1 }} onKeyDown={porCodigo} />
            <label style={{ whiteSpace: "nowrap" }}><input type="checkbox" role="switch" checked={!panel} onChange={(e) => setPanel(!e.target.checked)} /> Ocultar panel</label>
            <MenuOpciones opciones={[{ texto: "Nuevo registro", accion: nuevo }, { texto: "Guardar", accion: () => void guardar() }]} />
          </div>
          {lectura && <div style={{ background: "#fff3cd", border: "1px solid #ffc107", borderRadius: 5, padding: "6px 12px" }}>Documento registrado (solo lectura). Pulse «Nuevo» para registrar otro; las correcciones se hacen con un ajuste.</div>}
          <div style={{ overflow: "auto", maxHeight: "55vh", minHeight: 220, border: "1px solid #ddd", borderRadius: 6 }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.88rem" }}>
              <thead><tr>{["", "Nombre Comercial", "Cantidad *", ...(ingreso ? ["Precio T.Venta", "Lote *", "Vencimiento *"] : [exigeLote ? "Lote *" : "Lote", "Precio Compra", "Precio T.Compra", "Precio Venta", "Precio T.Venta"]), "Existencia"].map((t, i) => <th key={i} style={celda}>{t}</th>)}</tr></thead>
              <tbody>{lineas.map((l, i) => (
                <tr key={`${l.id}-${i}`} onContextMenu={(e) => { e.preventDefault(); setMenu({ id: l.id, x: e.clientX, y: e.clientY }); }}>
                  <td style={celda}>{!lectura && <button type="button" aria-label={`Quitar ${l.nombre}`} disabled={guardando} onClick={() => setLineas(lineas.filter((x) => x !== l))}>×</button>}</td>
                  <td style={celda}>{l.nombre}</td>
                  <td style={celda}><input type="number" min={1} disabled={lectura} style={{ ...campo, width: 80 }} value={l.cantidad} onChange={(e) => cambiar(l.id, { cantidad: e.target.value })} /></td>
                  {ingreso ? <>
                    <td style={celda}>{bs(Number(l.cantidad || 0) * l.venta)}</td>
                    <td style={celda}>{lectura ? l.lote || "SIN LOTE" : <><input list={`lotes-${l.id}`} placeholder="Nro. Documento" style={{ ...campo, width: 150 }} value={l.lote}
                      onChange={(e) => { const x = lotes[l.id]?.find((y) => y.numero_lote === e.target.value); cambiar(l.id, { lote: e.target.value, ...(x ? { vence: String(x.fecha_vencimiento).slice(0, 10) } : {}) }); }} />
                      <datalist id={`lotes-${l.id}`}>{lotes[l.id]?.map((x) => <option key={x.id} value={x.numero_lote} />)}</datalist></>}</td>
                    <td style={celda}><input type="date" disabled={lectura} style={{ ...campo, width: 150 }} value={l.vence} onChange={(e) => cambiar(l.id, { vence: e.target.value })} /></td>
                  </> : <>
                    <td style={celda}>{lectura ? l.lote : <select style={{ ...campo, width: 220 }} value={l.idLote} onChange={(e) => cambiar(l.id, { idLote: e.target.value })}><option value="">{exigeLote ? "Elija el lote…" : "Automático"}</option><option value="SIN">SIN LOTE</option>
                      {lotes[l.id]?.filter((x) => exigeLote || x.dias_para_vencer > 0).map((x) => <option key={x.id_lote} value={x.id_lote}>{x.numero_lote} · {x.fecha_vencimiento} · {x.cantidad_disponible}</option>)}</select>}</td>
                    <td style={celda}>{bs(l.compra)}</td><td style={celda}>{bs(Number(l.cantidad || 0) * l.compra)}</td><td style={celda}>{bs(l.venta)}</td><td style={celda}>{bs(Number(l.cantidad || 0) * l.venta)}</td>
                  </>}
                  <td style={celda}>{l.existencia}</td>
                </tr>))}</tbody>
            </table>
          </div>
          <div style={{ display: "flex", gap: 18, flexWrap: "wrap", justifyContent: "space-between", alignItems: "center" }}>
            <div style={{ display: "flex", gap: 18 }}><span><b>Cantidad:</b> {bs(totCant)}</span>{!ingreso && <span><b>Precio Compra:</b> {bs(totCompra)}</span>}<span><b>Precio Venta:</b> {bs(totVenta)}</span></div>
            <div style={{ display: "flex", gap: 10 }}>{boton("#28a745", "+ Nuevo", nuevo)}{boton("#6c757d", "Imprimir", imprimir)}
              <button type="button" disabled={guardando || lectura} style={{ ...btn("var(--primary, #0d6efd)"), opacity: guardando || lectura ? 0.6 : 1 }} onClick={() => void guardar()}>{guardando ? "Guardando…" : "Guardar"}</button></div>
          </div>
        </section>

        {panel && <aside style={{ flex: "2 1 340px", minWidth: 0, border: "1px solid #ddd", borderRadius: 6, padding: 10 }}>
          <div style={{ display: "flex", borderBottom: "1px solid #ddd", marginBottom: 8 }}>{pestana("productos", "Productos")}{pestana("historial", ingreso ? "Ingresos" : "Salidas")}</div>
          {pest === "productos" ? <>
            <div style={{ display: "flex", gap: 6, marginBottom: 8 }}>
              <select aria-label="Columna de búsqueda" style={{ ...campo, width: 170 }} value={columna} onChange={(e) => setColumna(e.target.value as typeof columna)}><option value="nombre">Nombre Comercial</option><option value="marca">Marca</option><option value="barras">Código Barras</option></select>
              <input placeholder="Buscar" style={campo} value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            {prods.error && <div style={{ color: "#c62828" }}>{prods.error}</div>}
            <div style={{ overflow: "auto", maxHeight: "60vh" }}><table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem" }}>
              <thead><tr>{["Nombre Comercial", "Marca", "Prec. Vent.", "Exist."].map((t) => <th key={t} style={celda}>{t}</th>)}</tr></thead>
              <tbody>{lista.map((p) => <tr key={p.id} tabIndex={0} style={{ cursor: "pointer" }} onClick={() => agregar(p)} onKeyDown={(e) => e.key === "Enter" && agregar(p)}
                onContextMenu={(e) => { e.preventDefault(); setMenu({ id: p.id, x: e.clientX, y: e.clientY }); }}><td style={{ ...celda, whiteSpace: "normal" }}>{p.nombre}</td><td style={celda}>{p.marca}</td><td style={celda}>{bs(p.venta)}</td><td style={celda}>{p.existencia}</td></tr>)}</tbody>
            </table></div>
          </> : <>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 8 }}>
              {ingreso ? <select aria-label="Motivo" style={{ ...campo, width: 160 }} value={fMotivo} onChange={(e) => setFMotivo(e.target.value)}><option value="">Todos los motivos</option>{MOTIVOS_INGRESO.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
                : <select aria-label="Periodo" style={{ ...campo, width: 150 }} value={periodo} onChange={(e) => setPeriodo(e.target.value)}><option value="mes">Este mes</option><option value="hoy">Hoy</option><option value="ayer">Ayer</option><option value="semana">Esta semana</option><option value="personalizado">Personalizado</option></select>}
              <input type="date" aria-label="Fecha inicial" style={{ ...campo, width: 145 }} value={rango[0]} disabled={!ingreso && periodo !== "personalizado"} onChange={(e) => setDesde(e.target.value)} />
              <input type="date" aria-label="Fecha final" style={{ ...campo, width: 145 }} value={rango[1]} disabled={!ingreso && periodo !== "personalizado"} onChange={(e) => setHasta(e.target.value)} />
              <input placeholder="Buscar" style={campo} value={busca} onChange={(e) => setBusca(e.target.value)} />
            </div>
            {hist.error && <div style={{ color: "#c62828" }}>{hist.error}</div>}
            <BotonesExportar datos={() => ({ titulo: ingreso ? "Ingresos de inventario" : "Salidas de inventario", resumen: { "Desde": rango[0] || "Todo", "Hasta": rango[1] || "Hoy", ...(busca ? { "Búsqueda": busca } : {}) },
              cabeceras: ["Tipo Documento", "Fecha", "Glosa", ...(ingreso ? ["Cantidad"] : [])],
              filas: filasHist.map((m) => [m.tipo_documento || (ingreso ? nombreMotivo(String(m.motivo)) : ({ otro: "Baja", vencimiento: "Vencimiento", merma: "Merma" } as Record<string, string>)[String(m.motivo)] || m.motivo), m.fecha_documento ? `${m.fecha_documento} ${local(m.created_at).slice(11)}` : local(m.created_at), m.observacion ?? "", ...(ingreso ? [m.cantidad] : [])]) })} />
            <div style={{ fontSize: "0.78rem", color: "#888", marginBottom: 4 }}>Doble clic para abrir el documento.</div>
            <div style={{ overflow: "auto", maxHeight: "55vh" }}><table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem" }}>
              <thead><tr>{["Tipo Documento", "Fecha", "Glosa", ...(ingreso ? ["Cantidad"] : [])].map((t) => <th key={t} style={celda}>{t}</th>)}</tr></thead>
              <tbody>{filasHist.map((m) => <tr key={m.id} tabIndex={0} style={{ cursor: "pointer" }} onDoubleClick={() => void abrir(m)} onKeyDown={(e) => e.key === "Enter" && void abrir(m)}>
                <td style={celda}>{m.tipo_documento || (ingreso ? nombreMotivo(String(m.motivo)) : ({ otro: "Baja", vencimiento: "Vencimiento", merma: "Merma" } as Record<string, string>)[String(m.motivo)] || m.motivo)}</td><td style={celda}>{m.fecha_documento ? `${m.fecha_documento} ${local(m.created_at).slice(11)}` : local(m.created_at)}</td><td style={{ ...celda, whiteSpace: "normal" }}>{m.observacion}</td>{ingreso && <td style={celda}>{m.cantidad}</td>}</tr>)}</tbody>
            </table></div>
          </>}
        </aside>}
      </div>
      <PrintFormatSelector abierto={formato} onCerrar={() => setFormato(false)} onElegir={(f) => imprimirLista(ingreso ? "Ingreso de inventario" : "Salida de inventario",
        ["Nombre Comercial", "Cantidad", "Lote", "Precio Venta", "Total"], lineas.map((l) => [l.nombre, l.cantidad, ingreso ? l.lote || (l.vence ? nro : "SIN LOTE") : lectura ? l.lote : lotes[l.id]?.find((x) => String(x.id_lote) === l.idLote)?.numero_lote ?? (l.idLote === "SIN" ? "SIN LOTE" : "Automático"), bs(l.venta), bs(Number(l.cantidad || 0) * l.venta)]),
        f === "thermal", [["Motivo", etiqueta], ["Nro. Documento", nro || "-"], ["Fecha", fecha], ["Glosa", glosa || "-"], ["Cantidad total", bs(totCant)], ["Total venta", bs(totVenta)]])} />
      <MenuContextual en={menu} onCerrar={() => setMenu(null)} opciones={[{ texto: "Editar Producto", accion: () => setEditar(menu!.id) }]} />
      <ProductoEditarModal abierto={editar !== null} productoId={editar} puedeEditar onCerrar={() => setEditar(null)} onGuardado={() => void prods.cargar()} />
    </Pagina>
  );
}
