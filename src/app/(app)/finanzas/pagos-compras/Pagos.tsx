"use client";
import JTabla from "@/components/comunes/JTabla";
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useCallback, useEffect, useState } from "react";
import { Alertas, Modal, api, confirmar, fmt, hoy, msgErr, useAlerta } from "../ui";

const VACIO = { fecha: hoy(), nro_documento: "", pagar_a: "", id_concepto: "", glosa: "", responsable: "", efectivo_referencia: "", efectivo_bs: "0.00", efectivo_sus: "0.00", tarjeta_referencia: "", tarjeta_bs: "0.00", tarjeta_sus: "0.00" };

function Inner() {
  const alerta = useAlerta();
  const [rows, setRows] = useState<any[] | null>(null); const [tot, setTot] = useState({ bs: 0, sus: 0 }); const [buscar, setBuscar] = useState("");
  const [conceptos, setConceptos] = useState<any[]>([]); const [usuarios, setUsuarios] = useState<{ id: any; nombre: string }[]>([]);
  const [open, setOpen] = useState(false); const [concepto, setConcepto] = useState<string | null>(null); const [form, setForm] = useState<any>(VACIO); const [busy, setBusy] = useState(false);
  const [pag, setPag] = useState({ actual: 1, ultima: 1 });
  const cargar = useCallback(async (b = buscar, page = 1) => { const d = await api(`/api/finanzas/pagos/compras?page=${page}&buscar=` + encodeURIComponent(b)); setRows(d.pagos?.data || []); setPag({ actual: d.pagos?.current_page || 1, ultima: d.pagos?.last_page || 1 }); setTot({ bs: d.total_bs || 0, sus: d.total_sus || 0 }); }, [buscar]);
  const cargarConceptos = () => api("/api/finanzas/pagos/conceptos").then((d) => Array.isArray(d) && setConceptos(d));
  useEffect(() => {
    cargar(); cargarConceptos();
    api("/api/finanzas/pagos/responsables").then((d) => Array.isArray(d) && setUsuarios(d)).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const set = (k: string) => (e: any) => setForm({ ...form, [k]: e.target.value });
  const totBs = (parseFloat(form.efectivo_bs) || 0) + (parseFloat(form.tarjeta_bs) || 0), totSus = (parseFloat(form.efectivo_sus) || 0) + (parseFloat(form.tarjeta_sus) || 0);

  async function nuevoConcepto() {
    const nombre = concepto?.trim(); if (!nombre) return alerta("Escriba el nombre del concepto", "warning");
    const r = await api("/api/finanzas/pagos/conceptos", { method: "POST", body: { nombre: nombre.trim() } });
    if (r.success) { await cargarConceptos(); setForm({ ...form, id_concepto: String(r.concepto.id) }); setConcepto(null); } else alerta(msgErr(r), "danger");
  }
  async function anular(id: number) {
    if (!(await confirmar("¿Anular este pago? Dejará de sumar en los totales."))) return;
    const r = await api("/api/finanzas/anular", { method: "POST", body: { tipo: "pago", id } });
    if (r.success) { cargar(); alerta("Pago anulado", "success"); } else alerta(msgErr(r), "danger");
  }
  async function guardar() {
    if (!form.fecha) return alerta("Ingrese la fecha", "warning");
    if (!form.pagar_a.trim()) return alerta("Ingrese a quién se paga", "warning");
    if (totBs <= 0) return alerta("El importe total debe ser mayor a cero", "warning");
    setBusy(true);
    const body = Object.fromEntries(Object.entries(form).map(([k, v]) => [k, v === "" ? null : v]));
    const r = await api("/api/finanzas/pagos/compras", { method: "POST", body }); setBusy(false);
    if (r.success) { setOpen(false); setForm(VACIO); cargar(); alerta("Pago registrado correctamente", "success"); } else alerta(msgErr(r), "danger");
  }
  return (
    <div className="fz-page">
      <div className="fz-head"><div><h2><i className="fas fa-file-invoice-dollar" /> Pagos y Compras</h2><p>Registro de pagos realizados a proveedores y terceros</p></div>
        <div style={{ display: "flex", gap: 8 }}><input className="fz-in" placeholder="Buscar..." value={buscar} onChange={(e) => setBuscar(e.target.value)} onKeyDown={(e) => e.key === "Enter" && cargar()} />
          <button className="fz-btn" onClick={() => { setForm({ ...VACIO, fecha: hoy() }); setConcepto(null); setOpen(true); }}><i className="fas fa-plus-circle" /> Nuevo Pago</button></div></div>
      <div className="fz-card"><div className="fz-card-head"><span><i className="fas fa-list" /> Pagos Registrados</span><span>{rows === null ? "Calculando totales…" : <>Total Bs: {fmt(tot.bs)} · Total $us: {fmt(tot.sus)}</>}</span></div>
        <div style={{ overflowX: "auto" }}><JTabla informe={{ titulo: "Pagos y compras", resumen: { "Total Bs": fmt(tot.bs), "Total $us": fmt(tot.sus), ...(buscar ? { "Búsqueda": buscar } : {}) }, todas: async () => {
          const filas: React.ReactNode[][] = [];
          for (let p = 1, u = 1; p <= u; p++) {
            const d = await api(`/api/finanzas/pagos/compras?page=${p}&buscar=` + encodeURIComponent(buscar)); u = d.pagos?.last_page || 1;
            for (const x of d.pagos?.data || []) filas.push([filas.length + 1, x.fecha, x.nro_documento || "", x.pagar_a, x.concepto?.nombre || x.concepto_texto || "", x.glosa || "", x.responsable || "", fmt(x.total_bs), fmt(x.total_sus)]);
          }
          return filas;
        } }} clave="finanzas_pagos" vacio={rows === null ? "CARGANDO..." : "SIN REGISTROS"} cols={[{ titulo: "#", w: 50 }, { titulo: "Fecha", w: 100 }, { titulo: "Nro. Doc.", w: 110 }, { titulo: "Pagar a" }, { titulo: "Concepto" }, { titulo: "Glosa" }, { titulo: "Responsable" }, { titulo: "Total Bs", w: 100, align: "right" }, { titulo: "Total $us", w: 100, align: "right" }, { titulo: "", w: 160 }]}
          rows={(rows ?? []).map((p, i) => [i + 1, p.fecha, p.nro_documento || "—", p.pagar_a, p.concepto?.nombre || p.concepto_texto ? <span key="c" className="fz-badge">{p.concepto?.nombre || p.concepto_texto}</span> : "—", p.glosa || "—", p.responsable || "—", <b key="b">{fmt(p.total_bs)}</b>, fmt(p.total_sus),
            <span key="ac"><a className="fz-btn sm" style={{ textDecoration: "none" }} target="_blank" href={`/finanzas/imprimir/pago/${p.id}`}>Imprimir</a> <button className="fz-btn sm sec" onClick={() => anular(p.id)}>Anular</button></span>])} /></div>
        {pag.ultima > 1 && <div style={{ display: "flex", gap: 10, justifyContent: "center", alignItems: "center", padding: 10 }}>
          <button className="fz-btn sm" disabled={pag.actual <= 1} onClick={() => cargar(buscar, pag.actual - 1)}>Anterior</button><span>Página {pag.actual} de {pag.ultima}</span>
          <button className="fz-btn sm" disabled={pag.actual >= pag.ultima} onClick={() => cargar(buscar, pag.actual + 1)}>Siguiente</button></div>}</div>
      {open && <Modal titulo="Nuevo pago" icono="fa-dollar-sign" ancho={520} onClose={() => setOpen(false)}
        pie={<button className="fz-btn" style={{ width: "100%" }} disabled={busy} onClick={guardar}><i className="fas fa-check" /> {busy ? "Guardando..." : "Aceptar"}</button>}>
        <div className="fz-row"><div className="f"><label>Fecha *</label><input type="date" value={form.fecha} onChange={set("fecha")} /></div><div className="f"><label>Nro. Documento:</label><input maxLength={100} value={form.nro_documento} onChange={set("nro_documento")} /></div></div>
        <div className="f"><label>Pagar a *</label><input maxLength={200} value={form.pagar_a} onChange={set("pagar_a")} /></div>
        <div className="f"><label>Concepto:</label><div style={{ display: "flex", gap: 6 }}><select value={form.id_concepto} onChange={set("id_concepto")}><option value="" />{conceptos.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}</select>
          <button type="button" className="fz-btn sm" onClick={cargarConceptos}>&#x21bb;</button><button type="button" className="fz-btn sm" title="Nuevo concepto" onClick={() => setConcepto(concepto === null ? "" : null)}>+</button></div>
          {concepto !== null && <div style={{ display: "flex", gap: 6, marginTop: 6 }}><input autoFocus maxLength={200} placeholder="Nombre del nuevo concepto" value={concepto} onChange={(e) => setConcepto(e.target.value)} onKeyDown={(e) => e.key === "Enter" && nuevoConcepto()} />
            <button type="button" className="fz-btn sm ok" onClick={nuevoConcepto}>Agregar</button></div>}</div>
        <div className="f"><label>Glosa / Descripción:</label><textarea rows={2} value={form.glosa} onChange={set("glosa")} /></div>
        <div className="f"><label>Responsable de pago:</label><select value={form.responsable} onChange={set("responsable")}><option value="" />{usuarios.map((u) => <option key={u.id} value={u.nombre}>{u.nombre}</option>)}</select></div>
        <table className="fz-table"><thead><tr><th>Método de Pago</th><th>Referencia</th><th>Importe Bs *</th><th>Importe $us</th></tr></thead><tbody>
          {(["efectivo", "tarjeta"] as const).map((m) => <tr key={m}><td><b>{m.toUpperCase()}</b></td><td><input maxLength={200} value={form[m + "_referencia"]} onChange={set(m + "_referencia")} /></td>
            <td><input type="number" step="0.01" min="0" value={form[m + "_bs"]} onChange={set(m + "_bs")} /></td><td><input type="number" step="0.01" min="0" value={form[m + "_sus"]} onChange={set(m + "_sus")} /></td></tr>)}
          <tr><td colSpan={2}><b>TOTAL IMPORTE:</b></td><td><b>{fmt(totBs)}</b></td><td><b>{fmt(totSus)}</b></td></tr></tbody></table></Modal>}
    </div>);
}
export default function Pagos() { return <Alertas><Inner /></Alertas>; }
