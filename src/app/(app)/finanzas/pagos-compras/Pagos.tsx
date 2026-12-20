"use client";
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useCallback, useEffect, useState } from "react";
import { Alertas, Modal, api, fmt, hoy, msgErr, useAlerta } from "../ui";

const VACIO = { fecha: hoy(), nro_documento: "", pagar_a: "", id_concepto: "", glosa: "", responsable: "", efectivo_referencia: "", efectivo_bs: "", efectivo_sus: "", tarjeta_referencia: "", tarjeta_bs: "", tarjeta_sus: "" };

function Inner() {
  const alerta = useAlerta();
  const [rows, setRows] = useState<any[] | null>(null); const [tot, setTot] = useState({ bs: 0, sus: 0 }); const [buscar, setBuscar] = useState("");
  const [conceptos, setConceptos] = useState<any[]>([]); const [usuarios, setUsuarios] = useState<string[]>([]);
  const [open, setOpen] = useState(false); const [form, setForm] = useState<any>(VACIO); const [busy, setBusy] = useState(false);
  const cargar = useCallback(async (b = buscar) => { const d = await api("/api/finanzas/pagos/compras?buscar=" + encodeURIComponent(b)); setRows(d.pagos?.data || []); setTot({ bs: d.total_bs || 0, sus: d.total_sus || 0 }); }, [buscar]);
  const cargarConceptos = () => api("/api/finanzas/pagos/conceptos").then((d) => Array.isArray(d) && setConceptos(d));
  useEffect(() => {
    cargar(); cargarConceptos();
    api("/api/usuarios-roles/usuarios").then((d) => { const l = Array.isArray(d) ? d : d.usuarios || d.data || []; setUsuarios(l.map((u: any) => u.nombre || u.name || "")); }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const set = (k: string) => (e: any) => setForm({ ...form, [k]: e.target.value });
  const totBs = (parseFloat(form.efectivo_bs) || 0) + (parseFloat(form.tarjeta_bs) || 0), totSus = (parseFloat(form.efectivo_sus) || 0) + (parseFloat(form.tarjeta_sus) || 0);

  async function nuevoConcepto() {
    const nombre = window.prompt("Nombre del nuevo concepto:"); if (!nombre?.trim()) return;
    const r = await api("/api/finanzas/pagos/conceptos", { method: "POST", body: { nombre: nombre.trim() } });
    if (r.success) { await cargarConceptos(); setForm({ ...form, id_concepto: String(r.concepto.id) }); } else alerta(msgErr(r), "danger");
  }
  async function guardar() {
    if (!form.pagar_a.trim()) return alerta("Ingrese a quién se paga", "warning");
    if (totBs <= 0) return alerta("El importe total debe ser mayor a cero", "warning");
    setBusy(true);
    const body = Object.fromEntries(Object.entries(form).map(([k, v]) => [k, v === "" ? null : v]));
    const r = await api("/api/finanzas/pagos/compras", { method: "POST", body }); setBusy(false);
    if (r.success) { setOpen(false); setForm(VACIO); cargar(); alerta("Pago registrado correctamente", "success"); } else alerta(msgErr(r), "danger");
  }
  return (
    <div className="fz-page">
      <div className="fz-head"><h2><i className="fas fa-file-invoice-dollar" /> Pagos y Compras</h2>
        <div style={{ display: "flex", gap: 8 }}><input className="fz-in" placeholder="Buscar..." value={buscar} onChange={(e) => setBuscar(e.target.value)} onKeyDown={(e) => e.key === "Enter" && cargar()} />
          <button className="fz-btn" onClick={() => { setForm({ ...VACIO, fecha: hoy() }); setOpen(true); }}><i className="fas fa-plus-circle" /> Nuevo Pago</button></div></div>
      <div className="fz-card"><div className="fz-card-head"><span>Pagos registrados</span><span>Total Bs {fmt(tot.bs)} · $us {fmt(tot.sus)}</span></div>
        <div style={{ overflowX: "auto" }}><table className="fz-table"><thead><tr><th>#</th><th>Fecha</th><th>Nro. Doc.</th><th>Pagar a</th><th>Concepto</th><th>Glosa</th><th>Responsable</th><th className="fz-r">Total Bs</th><th className="fz-r">Total $us</th><th /></tr></thead>
          <tbody>{rows === null ? <tr><td colSpan={9} className="fz-empty">Cargando...</td></tr> : !rows.length ? <tr><td colSpan={9} className="fz-empty"><i className="fas fa-inbox" /> Sin registros</td></tr>
            : rows.map((p, i) => <tr key={p.id}><td>{i + 1}</td><td>{p.fecha}</td><td>{p.nro_documento || "—"}</td><td>{p.pagar_a}</td><td>{p.concepto?.nombre || "—"}</td><td>{p.glosa || "—"}</td><td>{p.responsable || "—"}</td>
              <td className="fz-r"><b>{fmt(p.total_bs)}</b></td><td className="fz-r">{fmt(p.total_sus)}</td><td><a className="fz-btn sm" style={{ textDecoration: "none" }} target="_blank" href={`/finanzas/imprimir/pago/${p.id}`}>Imprimir</a></td></tr>)}</tbody></table></div></div>
      {open && <Modal titulo="Registrar Pago" icono="fa-file-invoice-dollar" clase="prim" ancho={680} onClose={() => setOpen(false)}
        pie={<><button className="fz-btn sec" onClick={() => setOpen(false)}>Cancelar</button><button className="fz-btn" disabled={busy} onClick={guardar}>{busy ? "Guardando..." : "Aceptar"}</button></>}>
        <div className="fz-row"><div className="f"><label>Fecha:</label><input type="date" value={form.fecha} onChange={set("fecha")} /></div><div className="f"><label>Nro. Documento:</label><input value={form.nro_documento} onChange={set("nro_documento")} /></div></div>
        <div className="f"><label>Pagar a:</label><input value={form.pagar_a} onChange={set("pagar_a")} /></div>
        <div className="f"><label>Concepto:</label><div style={{ display: "flex", gap: 6 }}><select value={form.id_concepto} onChange={set("id_concepto")}><option value="" />{conceptos.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}</select>
          <button type="button" className="fz-btn sm" onClick={cargarConceptos}>&#x21bb;</button><button type="button" className="fz-btn sm" onClick={nuevoConcepto}>+</button></div></div>
        <div className="f"><label>Glosa / Descripción:</label><textarea rows={2} value={form.glosa} onChange={set("glosa")} /></div>
        <div className="f"><label>Responsable de pago:</label><select value={form.responsable} onChange={set("responsable")}><option value="" />{usuarios.map((u) => <option key={u}>{u}</option>)}</select></div>
        <table className="fz-table"><thead><tr><th>Método de Pago</th><th>Referencia</th><th>Importe Bs</th><th>Importe $us</th></tr></thead><tbody>
          {(["efectivo", "tarjeta"] as const).map((m) => <tr key={m}><td>{m === "efectivo" ? "Efectivo" : "Tarjeta"}</td><td><input value={form[m + "_referencia"]} onChange={set(m + "_referencia")} /></td>
            <td><input type="number" step="0.01" min="0" value={form[m + "_bs"]} onChange={set(m + "_bs")} /></td><td><input type="number" step="0.01" min="0" value={form[m + "_sus"]} onChange={set(m + "_sus")} /></td></tr>)}
          <tr><td colSpan={2}><b>Total</b></td><td><b>{fmt(totBs)}</b></td><td><b>{fmt(totSus)}</b></td></tr></tbody></table></Modal>}
    </div>);
}
export default function Pagos() { return <Alertas><Inner /></Alertas>; }
