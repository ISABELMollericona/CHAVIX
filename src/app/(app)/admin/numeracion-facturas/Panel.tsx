"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import AccesoAvanzadoGate from "@/components/comunes/AccesoAvanzadoGate";

type J = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const BASE = "/api/admin/numeracion-facturas";
const clsEst = (e?: string | null) => { const x = String(e ?? "").toUpperCase();
  return ["VALIDADA", "ACEPTADA", "EMITIDA"].includes(x) ? "ok" : ["RECHAZADA", "ERROR_CONEXION", "SOAP_ERROR", "ERROR", "ANULADA"].includes(x) ? "mal" : "pen"; };
const fN = (n: number) => "F-" + String(n).padStart(6, "0");

async function api(url: string, body?: J): Promise<J> {
  try {
    const r = await fetch(url, body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : undefined);
    const j = await r.json().catch(() => ({}));
    if (r.status === 403 && j.codigo === "ACCESO_AVANZADO_REQUERIDO") location.reload();
    return { status: r.status, ...j };
  } catch (e) { return { status: 0, success: false, message: "No se pudo comunicar con el servidor: " + (e as Error).message }; }
}

const CSS = `.nf-wrap{max-width:1180px;margin:0 auto;padding:8px 6px 40px}.nf-top{display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between;margin-bottom:10px}
.nf-chip{display:inline-block;padding:3px 10px;border-radius:12px;font-size:12px;font-weight:700;background:#eaf3ff;color:#1d4f86}.nf-chip.prod{background:#fdecea;color:#922b21}
.nf-card{background:#fff;border:1px solid #d9e0ea;border-radius:10px;padding:12px 14px;margin-bottom:12px}
.nf-filtros{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;align-items:end}
.nf-filtros label,.nf-asig label{font-size:11px;font-weight:700;color:#5b6675;display:block;margin-bottom:2px}
.nf-filtros input,.nf-filtros select,.nf-asig input,.nf-asig select{width:100%;padding:6px 8px;border:1px solid #cfd6df;border-radius:6px;font-size:13px}
.nf-btn{padding:7px 14px;border:none;border-radius:7px;font-weight:700;font-size:13px;cursor:pointer;color:#fff;background:#1a5fa8}.nf-btn.rojo{background:#c0392b}.nf-btn.gris{background:#64748b}.nf-btn:disabled{opacity:.5;cursor:not-allowed}
.nf-tbl{width:100%;border-collapse:collapse;font-size:12.5px}.nf-tbl th{background:#f3f6fa;text-align:left;padding:6px 8px;border-bottom:1px solid #d9e0ea;position:sticky;top:0}
.nf-tbl td{padding:5px 8px;border-bottom:1px solid #eef1f5;vertical-align:top}.nf-tbl tr.bloq td{color:#8a94a3;background:#fafbfc}
.nf-est{font-size:11px;font-weight:700;padding:2px 7px;border-radius:10px;background:#eee}.nf-est.ok{background:#e6f7ec;color:#1a7a3f}.nf-est.mal{background:#fdecea;color:#922b21}.nf-est.pen{background:#fff3cd;color:#7a5b00}
.nf-asig{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:8px;align-items:end}
.nf-msg{margin-top:8px;padding:8px 12px;border-radius:6px;font-size:13px}.nf-msg.ok{background:#e6f7ec;color:#1a7a3f}.nf-msg.err{background:#fdecea;color:#922b21}
@media screen and (max-width:1023.98px){.nf-wrap{padding:8px 4px 32px}.nf-tbl{min-width:680px}.nf-wrap div[style*="max-width: 820px"]{overflow-x:auto}.nf-wrap div[style*="max-width: 820px"] .nf-tbl{min-width:560px}}
@media screen and (max-width:767.98px){.nf-filtros{grid-template-columns:repeat(2,minmax(0,1fr))}.nf-asig{grid-template-columns:minmax(0,1fr)}.nf-asig > [style*="span 2"]{grid-column:auto !important}.nf-filtros input,.nf-filtros select,.nf-asig input,.nf-asig select{font-size:16px;min-height:40px}.nf-filtros input[type=checkbox]{min-height:0}.nf-btn{min-height:40px}.nf-top h3{font-size:1.1rem}.nf-wrap div[style*="max-width: 820px"]{padding:12px !important}}
@media screen and (max-width:1023.98px){.nf-wrap > div[style*="space-between"]{flex-wrap:wrap;gap:8px}.nf-btn{min-height:36px}.nf-card[style*="max-height"]{-webkit-overflow-scrolling:touch}}
@media screen and (max-width:767.98px){.nf-wrap div[style*="position: fixed"]{padding:12px 6px !important}.nf-top > div{max-width:100%}}`;

export default function Panel({ frase }: { frase: string }) {
  return <AccesoAvanzadoGate><Contenido frase={frase} /></AccesoAvanzadoGate>;
}

function Contenido({ frase }: { frase: string }) {
  const [f, setF] = useState({ q: "", estado_siat: "", estado: "", desde: "", hasta: "", tipo: "", por_pagina: "25", solo: false });
  const [pagina, setPagina] = useState(1);
  const [d, setD] = useState<J | null>(null);
  const [err, setErr] = useState("");
  const [sel, setSel] = useState<number[]>([]);
  const [a, setA] = useState({ modo: "uno", numero: "", motivo: "", conf: "" });
  const [prev, setPrev] = useState<{ html?: string; texto?: string }>({});
  const [msg, setMsg] = useState<{ t: "ok" | "err"; html: string } | null>(null);
  const [det, setDet] = useState<J | "cargando" | null>(null);

  const cargar = useCallback(async (p = pagina, filtros = f) => {
    const qs = new URLSearchParams({ pagina: String(p), por_pagina: filtros.por_pagina });
    (["q", "estado_siat", "estado", "desde", "hasta", "tipo"] as const).forEach((k) => { if (filtros[k]) qs.set(k, filtros[k]); });
    if (filtros.solo) qs.set("solo_editables", "1");
    const r = await api(`${BASE}/datos?${qs}`);
    if (!r.success) { setErr(r.message || "Error al cargar"); return; }
    setErr(""); setD(r);
  }, [pagina, f]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { cargar(pagina); }, [pagina]);

  const ini = parseInt(a.numero, 10);
  const valido = sel.length > 0 && Number.isFinite(ini) && ini > 0 && a.motivo.trim().length >= 3 && a.conf.trim() === frase && (a.modo === "consecutivo" || sel.length === 1);
  const previa = useMemo(() => {
    if (a.modo === "desde") return sel.length === 1 ? "Elija el número de esta factura: las siguientes renumerables irán 1 más cada una." : "Use el botón «Esta es la…» de la fila que será la primera.";
    if (!sel.length || !(ini > 0)) return "";
    const ids = [...sel].sort((x, y) => x - y);
    const m = ids.map((id, i) => `#${id} → ${fN(a.modo === "uno" ? ini : ini + i)}`);
    return "Vista previa: " + (m.length > 12 ? m.slice(0, 12).join(" · ") + ` … (${m.length})` : m.join(" · "));
  }, [a.modo, ini, sel]);

  async function vistaPrevia() {
    const r = await api(`${BASE}/asignar`, { modo: "desde", ids: sel, numero: ini, motivo: a.motivo.trim() || "vista previa", vista_previa: true });
    if (!r.success) { setPrev({ texto: (r.errores || [r.message || "Error"]).join(" · ") }); return; }
    const l = r.plan.map((c: J) => `#${c.id}: ${c.anterior} → ${c.nuevo}`);
    setPrev({ texto: `Se renumerarían ${r.cantidad} factura(s): ` + (l.length > 15 ? l.slice(0, 15).join(" · ") + " …" : l.join(" · ")) });
  }
  async function asignar() {
    const r = await api(`${BASE}/asignar`, { modo: a.modo, ids: sel, numero: ini, motivo: a.motivo.trim(), confirmacion: a.conf.trim() });
    if (!r.success) {
      const e = (r.errores || (r.errors ? Object.values(r.errors).flat() : [r.message || "Error"])) as string[];
      setMsg({ t: "err", html: "No se guardó nada.\n" + e.join("\n") }); return;
    }
    setSel([]); setA({ ...a, conf: "" }); await cargar();
    setMsg({ t: "ok", html: r.message + "\n" + r.cambios.map((c: J) => `#${c.id}: ${c.anterior} → ${c.nuevo}`).join("\n") });
  }
  async function verDetalle(id: number) { setDet("cargando"); const r = await api(`${BASE}/detalle/${id}`); setDet(r.success ? r : { error: r.message || "No se pudo cargar el detalle." }); }
  const set = (k: string, v: string | boolean) => setF((x) => ({ ...x, [k]: v }));
  const filas: J[] = d?.filas ?? [];
  const editables = filas.filter((x) => x.editable);

  return (
    <div className="nf-wrap">
      <meta name="robots" content="noindex,nofollow" /><style>{CSS}</style>
      <div className="nf-top">
        <div><h3 style={{ margin: 0 }}>Asignar números a facturas</h3>
          <div style={{ fontSize: 12, color: "#64748b" }}>Herramienta interna (oculta). Solo se pueden renumerar facturas que el SIN todavía no aceptó.</div></div>
        <div><span className={"nf-chip" + (d?.ambiente === 1 ? " prod" : "")}>{d ? "Ambiente activo: " + (d.ambiente === 1 ? "Producción" : "Pruebas / Piloto") : "…"}</span>{" "}
          <span className="nf-chip">{d ? `Último: ${d.contador.ultimo} · Próxima: ${fN(d.contador.proximo)}` : "contador…"}</span></div>
      </div>
      <div className="nf-card"><div className="nf-filtros">
        <div><label>Buscar (número, id, cliente, NIT, CUF)</label><input value={f.q} onChange={(e) => set("q", e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { setPagina(1); cargar(1); } }} placeholder="F-000284, 12, Juan…" /></div>
        <div><label>Estado SIAT</label><select value={f.estado_siat} onChange={(e) => set("estado_siat", e.target.value)}><option value="">Todos</option><option value="NULO">Sin estado</option>
          {["PENDIENTE_SIAT", "RECHAZADA", "ERROR_CONEXION", "SOAP_ERROR", "OBSERVADA", "PENDIENTE_OFFLINE", "VALIDADA", "ACEPTADA", "ENVIADA", "EN_PAQUETE", "ANULADA"].map((x) => <option key={x}>{x}</option>)}</select></div>
        <div><label>Estado local</label><select value={f.estado} onChange={(e) => set("estado", e.target.value)}><option value="">Todos</option>{["EMITIDA", "PENDIENTE_SIAT", "ANULADA"].map((x) => <option key={x}>{x}</option>)}</select></div>
        <div><label>Desde</label><input type="date" value={f.desde} onChange={(e) => set("desde", e.target.value)} /></div>
        <div><label>Hasta</label><input type="date" value={f.hasta} onChange={(e) => set("hasta", e.target.value)} /></div>
        <div><label>Tipo</label><select value={f.tipo} onChange={(e) => set("tipo", e.target.value)}><option value="">Todos</option><option value="factura">Facturas SIAT (F-)</option><option value="nota">Notas de venta / otros</option></select></div>
        <div><label>Por página</label><select value={f.por_pagina} onChange={(e) => set("por_pagina", e.target.value)}><option>25</option><option>50</option><option>100</option></select></div>
        <div><label><input type="checkbox" style={{ width: "auto" }} checked={f.solo} onChange={(e) => set("solo", e.target.checked)} /> Solo renumerables</label>
          <button className="nf-btn" onClick={() => { setPagina(1); cargar(1); }}>Buscar</button>{" "}
          <button className="nf-btn gris" onClick={() => { const v = { q: "", estado_siat: "", estado: "", desde: "", hasta: "", tipo: "", por_pagina: f.por_pagina, solo: false }; setF(v); setPagina(1); cargar(1, v); }}>Limpiar</button></div>
      </div></div>

      <div className="nf-card" style={{ padding: 0, overflow: "auto", maxHeight: 430 }}>
        <table className="nf-tbl"><thead><tr>
          <th style={{ width: 28 }}><input type="checkbox" title="Seleccionar las renumerables de esta página" checked={editables.length > 0 && editables.every((x) => sel.includes(x.id))}
            onChange={(e) => setSel(e.target.checked ? [...new Set([...sel, ...editables.map((x) => x.id)])] : sel.filter((i) => !editables.some((x) => x.id === i)))} /></th>
          <th>ID</th><th>Número</th><th>Fecha</th><th>Cliente</th><th style={{ textAlign: "right" }}>Total</th><th>Estado</th><th>Estado SIAT</th><th>Nota</th></tr></thead>
          <tbody>{err ? <tr><td colSpan={9}>{err}</td></tr> : !d ? <tr><td colSpan={9}>Cargando…</td></tr> : filas.length ? filas.map((x) => (
            <tr key={x.id} className={x.editable ? "" : "bloq"}>
              <td><input type="checkbox" disabled={!x.editable} title={x.motivo ?? ""} checked={sel.includes(x.id)} onChange={(e) => setSel(e.target.checked ? [...sel, x.id] : sel.filter((i) => i !== x.id))} /></td>
              <td><a href="#" title="Ver detalle de la factura" onClick={(e) => { e.preventDefault(); verDetalle(x.id); }}>{x.id}</a></td>
              <td><strong>{x.numero}</strong></td><td>{String(x.fecha).slice(0, 16)}</td><td>{x.cliente}</td><td style={{ textAlign: "right" }}>{x.total.toFixed(2)}</td>
              <td><span className={"nf-est " + clsEst(x.estado)}>{x.estado}</span></td><td><span className={"nf-est " + clsEst(x.estado_siat)}>{x.estado_siat ?? "—"}</span></td>
              <td style={{ maxWidth: 260 }}>{x.editable ? <button type="button" className="nf-btn gris" style={{ padding: "2px 8px", fontSize: 11 }} onClick={() => { setSel([x.id]); setA({ ...a, modo: "desde" }); }}>Esta es la…</button> : <span style={{ fontSize: 11 }}>{x.motivo}</span>}</td>
            </tr>)) : <tr><td colSpan={9}>Sin resultados con esos filtros.</td></tr>}</tbody></table>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12, fontSize: 12.5 }}>
        <span>{d ? `${d.total} factura(s)` : ""}</span>
        <span><button className="nf-btn gris" disabled={!d || d.pagina <= 1} onClick={() => setPagina(pagina - 1)}>‹</button> {d ? `Página ${d.pagina} de ${d.paginas}` : ""} <button className="nf-btn gris" disabled={!d || d.pagina >= d.paginas} onClick={() => setPagina(pagina + 1)}>›</button></span>
      </div>

      <div className="nf-card">
        <strong>Asignar número a la selección</strong> <span className="nf-chip">{sel.length} seleccionada{sel.length === 1 ? "" : "s"}</span>
        <div className="nf-asig" style={{ marginTop: 8 }}>
          <div><label>Modo</label><select value={a.modo} onChange={(e) => setA({ ...a, modo: e.target.value })}><option value="uno">Una factura → este número</option><option value="consecutivo">Varias → correlativas desde este número</option><option value="desde">Esta es la N y las siguientes van en orden</option></select></div>
          <div><label>Número (inicial)</label><input type="number" min={1} step={1} placeholder="Ej. 284" value={a.numero} onChange={(e) => setA({ ...a, numero: e.target.value })} /></div>
          <div style={{ gridColumn: "span 2" }}><label>Motivo (queda en el historial)</label><input maxLength={200} value={a.motivo} onChange={(e) => setA({ ...a, motivo: e.target.value })} placeholder="Ej. corregir salto de numeración" /></div>
          <div><label>Escriba <b>{frase}</b> para confirmar</label><input autoComplete="off" value={a.conf} onChange={(e) => setA({ ...a, conf: e.target.value })} /></div>
          <div>{a.modo === "desde" && sel.length === 1 && ini > 0 && <button className="nf-btn gris" onClick={vistaPrevia} style={{ marginRight: 6 }}>Vista previa</button>}
            <button className="nf-btn rojo" disabled={!(valido || (a.modo === "desde" && sel.length === 1 && ini > 0 && a.motivo.trim().length >= 3 && a.conf.trim() === frase))} onClick={asignar}>Asignar números</button></div>
        </div>
        <div style={{ fontSize: 12, color: "#475569", marginTop: 6, wordBreak: "break-word" }}>{prev.texto ?? previa}</div>
        {msg && <div className={"nf-msg " + msg.t} style={{ whiteSpace: "pre-line" }}>{msg.html}</div>}
      </div>

      {det && (
        <div onClick={(e) => { if (e.target === e.currentTarget) setDet(null); }} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.5)", zIndex: 9999, display: "flex", alignItems: "flex-start", justifyContent: "center", overflow: "auto", padding: "30px 10px" }}>
          <div style={{ background: "#fff", borderRadius: 12, maxWidth: 820, width: "100%", padding: "16px 18px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h4 style={{ margin: 0 }}>{det !== "cargando" && det.factura ? `Factura ${det.factura.numero} (#${det.factura.id})` : "Detalle"}</h4>
              <button className="nf-btn gris" onClick={() => setDet(null)}>Cerrar</button></div>
            <div style={{ fontSize: 13, marginTop: 10 }}>{det === "cargando" ? "Cargando…" : det.error ? det.error : <Detalle r={det} />}</div>
          </div>
        </div>)}

      <details className="nf-card"><summary style={{ cursor: "pointer", fontWeight: 700 }}>Historial de renumeraciones (últimas 15)</summary>
        <ul style={{ fontSize: 12, margin: "8px 0 0 18px" }}>{(d?.historial ?? []).length ? d!.historial.map((h: J, i: number) => <li key={i}>{h.fecha} — {h.usuario}: factura #{h.id} {h.anterior} → <strong>{h.nuevo}</strong> ({h.motivo})</li>) : <li>Sin cambios registrados.</li>}</ul></details>
    </div>
  );
}

function Detalle({ r }: { r: J }) {
  const f = r.factura, c = r.cliente, s = r.siat; const m = (n: number) => Number(n).toFixed(2);
  const kv = (k: string, v: unknown) => <div key={k}><span style={{ color: "#64748b" }}>{k}:</span> <strong>{String(v ?? "—")}</strong></div>;
  return (<>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))", gap: "4px 16px" }}>
      {kv("Número SIAT", f.numero_siat)}{kv("Fecha", String(f.fecha).slice(0, 16))}{kv("Estado", f.estado)}{kv("Estado SIAT", f.estado_siat)}{kv("Forma de pago", f.forma_pago)}{kv("Total", m(f.total))}
      {kv("Descuento", f.descuento.valor ? `${f.descuento.valor} ${f.descuento.tipo ?? ""}` : "—")}{kv("Sector", f.sector)}{kv("Punto de venta", f.punto_venta)}{kv("Emisión", f.emision)}
      {kv("Cliente", c?.nombre)}{kv("Documento", c?.documento)}{kv("Vendedor", f.usuario)}{kv("Recepción SIN", f.recepcion)}{f.motivo_anulacion && kv("Motivo anulación", f.motivo_anulacion)}
    </div>
    <div style={{ margin: "6px 0", wordBreak: "break-all" }}><span style={{ color: "#64748b" }}>CUF:</span> <code>{f.cuf || "—"}</code></div>
    <table className="nf-tbl" style={{ marginTop: 8 }}><thead><tr><th>Código</th><th>Producto</th><th>Lote</th><th style={{ textAlign: "right" }}>Cant.</th><th style={{ textAlign: "right" }}>Precio</th><th>Desc.</th><th style={{ textAlign: "right" }}>Subtotal</th></tr></thead>
      <tbody>{r.lineas.map((l: J, i: number) => <tr key={i}><td>{l.codigo}</td><td>{l.producto}</td><td>{l.lote}</td><td style={{ textAlign: "right" }}>{l.cantidad}</td><td style={{ textAlign: "right" }}>{m(l.precio)}</td><td>{l.descuento}</td><td style={{ textAlign: "right" }}>{m(l.subtotal)}</td></tr>)}</tbody></table>
    {s && <div style={{ marginTop: 10 }}><strong>Registro SIAT</strong>: estado {s.estado} · general {s.general} · ambiente {s.ambiente} · recepción {s.recepcion ?? "—"} · reintentable {s.reintentable ? "sí" : "no"} · intentos {s.intentos ?? 0}{s.error ? ` · error: ${s.error}` : ""}</div>}
    <div style={{ marginTop: 8 }}>{r.renumerable ? <span className="nf-est ok">Se puede renumerar</span> : <><span className="nf-est mal">No se puede renumerar</span> {r.motivo_bloqueo}</>}</div>
    {r.renumeraciones.length > 0 && <div style={{ marginTop: 8 }}><strong>Renumeraciones</strong><ul style={{ margin: "4px 0 0 18px" }}>{r.renumeraciones.map((h: J, i: number) => <li key={i}>{h.fecha} — {h.usuario}: {h.anterior} → {h.nuevo} ({h.motivo})</li>)}</ul></div>}
  </>);
}
