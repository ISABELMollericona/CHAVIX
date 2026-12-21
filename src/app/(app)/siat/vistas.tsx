"use client";
import React from "react";
import { P, api, btn, box, Tabla } from "../compras/ui";

/* eslint-disable @typescript-eslint/no-explicit-any */
const fecha = (v: unknown) => { if (!v) return "—"; const s = String(v); const d = new Date(/^\d{4}-\d\d-\d\d[ T][\d:.]+$/.test(s) ? s.replace(" ", "T") + "Z" : s); return isNaN(d.getTime()) ? String(v) : d.toLocaleString("es-BO", { timeZone: "America/La_Paz", hour12: false }); };

function Marco({ titulo, sub, children }: { titulo: string; sub?: string; children: React.ReactNode }) {
  return (
    <div className="cz-wrap" style={{ padding: 16, display: "flex", flexDirection: "column", gap: 10 }}>
      <h2 style={{ color: P, margin: 0 }}>{titulo}</h2>
      {sub && <div style={{ fontSize: 13, opacity: 0.75 }}>{sub}</div>}
      {children}
    </div>
  );
}
const Msg = ({ m, err }: { m: string; err?: boolean }) => (m ? <div style={{ background: err ? "#fdecea" : "#eef6ff", padding: 8, borderRadius: 4 }}>{m}</div> : null);

/** Mensaje claro si la API devuelve error (p. ej. SIAT sin conexión/credenciales). */
const err = (r: { ok: boolean; status: number; data: any }) => r.data?.message ?? r.data?.error ?? (r.ok ? "" : `Error ${r.status}`);

export function Homologacion() {
  const [rows, setRows] = React.useState<any[]>([]);
  const [filtro, setFiltro] = React.useState("todos");
  const [q, setQ] = React.useState("");
  const [cat, setCat] = React.useState<any[]>([]);
  const [edit, setEdit] = React.useState<Record<number, string>>({});
  const [msg, setMsg] = React.useState(""); const [cargando, setCargando] = React.useState(true);
  const cargar = React.useCallback(async () => {
    setCargando(true);
    const r = await api("/api/siat/productos-servicios/homologacion");
    setRows(r.data?.data ?? []); setMsg(err(r)); setCargando(false);
  }, []);
  React.useEffect(() => { void cargar(); }, [cargar]);
  React.useEffect(() => { api("/api/siat/productos-servicios?buscar=").then((r) => setCat(r.data?.data ?? [])); }, []);
  const con = rows.filter((r) => r.codigo_producto_sin).length;
  const vis = rows.filter((r) => (filtro === "con" ? r.codigo_producto_sin : filtro === "sin" ? !r.codigo_producto_sin : true) &&
    (!q || `${r.nombre_generico} ${r.nombre_comercial} ${r.codigo}`.toLowerCase().includes(q.toLowerCase())));
  const guardar = async (id: number) => {
    const r = await api("/api/siat/productos-servicios", "POST", { id_producto: id, codigo_producto_sin: edit[id] || null });
    setMsg(r.ok ? "Código SIAT guardado" : err(r)); if (r.ok) { setEdit((e) => { const n = { ...e }; delete n[id]; return n; }); await cargar(); }
  };
  return (
    <Marco titulo="Homologación de productos — SIAT" sub="Vincula cada producto con su código del catálogo SIN para la facturación electrónica">
      <datalist id="cat-sin">{cat.map((c) => <option key={c.id} value={c.codigo_producto}>{c.descripcion_producto}</option>)}</datalist>
      <div className="cz-bar" style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <span>Total: <b>{rows.length}</b> · Con código: <b>{con}</b> · Sin código: <b>{rows.length - con}</b></span>
        <select style={box} value={filtro} onChange={(e) => setFiltro(e.target.value)}><option value="todos">Todos los productos</option><option value="con">Con código SIAT</option><option value="sin">Sin código SIAT</option></select>
        <input style={box} placeholder="Buscar…" value={q} onChange={(e) => setQ(e.target.value)} />
        <button style={btn(P)} onClick={cargar}>Refrescar</button>
      </div>
      <Msg m={msg} err />
      {cargando ? <div>Cargando productos…</div> : (
        <Tabla cols={["Nombre genérico", "Nombre comercial", "Cód. interno", "Código SIAT actual", "Asignar código SIN", ""]}
          rows={vis.map((r) => [r.nombre_generico ?? "", r.nombre_comercial ?? "", r.codigo, r.codigo_producto_sin || "SIN ASIGNAR",
            <input key="i" list="cat-sin" style={{ ...box, width: 130 }} value={edit[r.id] ?? ""} placeholder="código" onChange={(e) => setEdit({ ...edit, [r.id]: e.target.value })} />,
            <button key="g" disabled={edit[r.id] === undefined} style={{ ...btn(P), padding: "3px 10px" }} onClick={() => guardar(r.id)}>Guardar</button>])} />
      )}
    </Marco>
  );
}

export function Inspector() {
  const [d, setD] = React.useState<any>(null); const [msg, setMsg] = React.useState("");
  const cargar = React.useCallback(async () => { const r = await api("/api/siat/inspector"); setD(r.data); setMsg(err(r)); }, []);
  React.useEffect(() => { void cargar(); const t = setInterval(cargar, 15000); return () => clearInterval(t); }, [cargar]);
  const c = d?.config;
  return (
    <Marco titulo="Monitor de envíos — lo que se manda al SIAT" sub="Datos de conexión y últimos envíos de facturas (solo lectura)">
      <div><button style={btn(P)} onClick={cargar}>Refrescar</button></div>
      <Msg m={msg} err />
      {d && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(240px,1fr))", gap: 10 }}>
          <Card t="Servicio">Ambiente: {d.ambiente ?? "no definido"} · Modalidad: {d.modalidad}<div style={{ fontSize: 12, wordBreak: "break-all" }}>WSDL: {d.wsdl ?? "no configurado"}</div></Card>
          <Card t="Identificación">NIT: {d.nit ?? "—"}<div>Sistema: {d.codigo_sistema ?? "—"}</div><div>Sucursal {c?.codigo_sucursal ?? "—"} · PV {c?.codigo_punto_venta ?? "—"}</div></Card>
          <Card t="CUIS / CUFD">CUIS: {c?.cuis ?? "—"}<div>Vence: {fecha(c?.fecha_vigencia_cuis)}</div><div>CUFD vence: {fecha(c?.fecha_vigencia_cufd)}</div></Card>
        </div>
      )}
      <Tabla cols={["ID", "Factura", "CUF", "Estado", "Recepción", "Envío", "Intentos", "Error"]}
        rows={(d?.facturas ?? []).map((f: any) => [f.id, f.id_factura, String(f.cuf ?? "").slice(0, 20) + "…", f.estado_siat ?? "", f.numero_recepcion ?? "", fecha(f.fecha_envio_siat), f.intentos_envio ?? 0, String(f.mensaje_error ?? "").slice(0, 80)])} />
    </Marco>
  );
}

export function Masiva() {
  const [pend, setPend] = React.useState<any[]>([]); const [lotes, setLotes] = React.useState<any[]>([]);
  const [msg, setMsg] = React.useState(""); const [tab, setTab] = React.useState<"pend" | "lotes">("pend"); const [sel, setSel] = React.useState<number[]>([]);
  const cargar = React.useCallback(async () => {
    const [p, l] = await Promise.all([api("/api/siat/masiva/pendientes"), api("/api/siat/masiva/lotes")]);
    setPend(p.data?.data ?? []); setLotes(l.data?.data ?? []); setMsg(err(p) || err(l));
  }, []);
  React.useEffect(() => { void cargar(); }, [cargar]);
  const enviar = async () => {
    if (!sel.length || !confirm(`¿Enviar ${sel.length} factura(s) a SIAT en un lote masivo?`)) return;
    const r = await api("/api/siat/masiva/enviar", "POST", { ids: sel }); setMsg(r.data?.message ?? r.data?.mensaje ?? (r.ok ? "Lote enviado" : err(r))); setSel([]); await cargar();
  };
  const validar = async (id: number) => { const r = await api(`/api/siat/masiva/validar/${id}`, "POST"); setMsg(r.data?.message ?? (r.ok ? "Validación solicitada" : err(r))); await cargar(); };
  return (
    <Marco titulo="Emisión masiva SIAT" sub="Facturas emitidas en modalidad masiva pendientes de envío">
      <div className="cz-bar" style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button style={btn(tab === "pend" ? P : "#888")} onClick={() => setTab("pend")}>Facturas pendientes ({pend.length})</button>
        <button style={btn(tab === "lotes" ? P : "#888")} onClick={() => setTab("lotes")}>Historial de lotes ({lotes.length})</button>
        <button style={btn("#555")} onClick={cargar}>Refrescar</button>
        <button style={btn("#c0392b")} disabled={!sel.length} onClick={enviar}>Enviar lote masivo ({sel.length})</button>
      </div>
      <Msg m={msg} err />
      {tab === "pend" ? (pend.length ? <Tabla cols={["Sel", "ID", "Factura", "CUF", "Estado"]} rows={pend.map((r) => [
        <input key="c" type="checkbox" checked={sel.includes(Number(r.id))} onChange={(e) => setSel(e.target.checked ? [...sel, Number(r.id)] : sel.filter((x) => x !== Number(r.id)))} />,
        r.id, r.id_factura, String(r.cuf ?? "").slice(0, 16) + "…", r.estado_general ?? ""])} /> : <div>Sin facturas pendientes.</div>)
        : <Tabla cols={["ID", "Facturas", "Estado", "Recepción", "Creado", ""]} rows={lotes.map((r) => [r.id, r.cantidad_facturas, r.estado_paquete, r.codigo_recepcion ?? "", fecha(r.created_at),
          <button key="v" style={{ ...btn("#e67e22"), padding: "3px 10px" }} onClick={() => validar(Number(r.id))}>Validar</button>])} />}
    </Marco>
  );
}

export function Solucionador() {
  const [d, setD] = React.useState<any>(null); const [msg, setMsg] = React.useState(""); const [busy, setBusy] = React.useState(false);
  const diag = async () => { setBusy(true); const r = await api("/api/siat/solucionador"); setD(r.data); setMsg(err(r)); setBusy(false); };
  const reparar = async () => {
    if (!confirm("Reparar ahora: modifica SOLO la base local (no llama al SIN). ¿Continuar?")) return;
    setBusy(true); const r = await api("/api/siat/solucionador", "POST", {}); setD(r.data); setMsg(err(r) || "Reparación aplicada"); setBusy(false);
  };
  React.useEffect(() => { void diag(); }, []);
  const hs: any[] = d?.hallazgos ?? [];
  return (
    <Marco titulo="Solucionador de envío SIAT" sub="Detecta lo que bloquea el envío de paquetes (paquetes atascados, facturas huérfanas, eventos sin respuesta…). Solo toca la base local; nunca llama al SIAT.">
      <div className="cz-bar" style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button style={btn(P)} disabled={busy} onClick={diag}>Diagnosticar</button>
        <button style={btn("#e67e22")} disabled={busy} onClick={reparar}>Reparar ahora</button>
      </div>
      <Msg m={busy ? "Procesando…" : msg} err={!!msg && !busy} />
      {d && <div>Hallazgos: <b>{hs.length}</b> · Acción manual: <b>{hs.filter((h) => h.manual).length}</b> · Reparados: <b>{hs.reduce((s, h) => s + (h.reparados ?? 0), 0)}</b></div>}
      {d?.errores && Object.keys(d.errores).length > 0 && <Msg err m={"Chequeos con error: " + Object.entries(d.errores).map(([k, v]) => `${k}: ${v}`).join(" · ")} />}
      {d && !hs.length && <div>✅ Sin hallazgos.</div>}
      {hs.map((h) => (
        <div key={h.codigo} style={{ border: "1px solid #ddd", borderRadius: 6, padding: 10 }}>
          <b>{h.titulo}</b> <span style={{ fontSize: 12, opacity: 0.7 }}>({h.severidad}{h.manual ? " · acción manual" : ""})</span>
          <div style={{ fontSize: 13 }}>{h.accion}</div>
          <div style={{ fontSize: 12, opacity: 0.7 }}>{h.ids.length} afectado(s): {h.ids.slice(0, 15).join(", ")}{h.ids.length > 15 ? "…" : ""}{h.reparados ? ` · reparados: ${h.reparados}` : ""}</div>
        </div>
      ))}
    </Marco>
  );
}

function Card({ t, children }: { t: string; children: React.ReactNode }) {
  return <div style={{ border: "1px solid #ddd", borderRadius: 6, padding: 12 }}><div style={{ fontWeight: 700, color: P, marginBottom: 6 }}>{t}</div>{children}</div>;
}
