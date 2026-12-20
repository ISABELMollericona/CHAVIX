"use client";
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useCallback, useEffect, useState } from "react";
import { Alertas, Badge, Modal, api, fmt, hoy, msgErr, useAlerta } from "../ui";

const linea = () => ({ id_cuenta: "", glosa_detalle: "", debe: "", haber: "" });
const NUEVO = () => ({ id: "", fecha: hoy(), tipo_asiento: "DIARIO", documento_referencia: "", glosa: "", estado: "BORRADOR", detalles: [linea(), linea()] });

function Inner() {
  const alerta = useAlerta();
  const [f, setF] = useState({ desde: "", hasta: "", tipo: "", estado: "" }); const [asientos, setAsientos] = useState<any[]>([]); const [cuentas, setCuentas] = useState<any[]>([]); const [ed, setEd] = useState<any>(null);
  const cargar = useCallback(async () => { const d = await api(`/api/contabilidad/libro-diario/listar?fecha_desde=${f.desde}&fecha_hasta=${f.hasta}&tipo_asiento=${f.tipo}&estado=${f.estado}`); setAsientos(d.asientos || []); }, [f]);
  useEffect(() => { cargar(); api("/api/contabilidad/plan-cuentas/detalle").then((d) => setCuentas(d.cuentas || [])); }, [cargar]);
  const td = ed ? ed.detalles.reduce((s: number, d: any) => s + (parseFloat(d.debe) || 0), 0) : 0, th = ed ? ed.detalles.reduce((s: number, d: any) => s + (parseFloat(d.haber) || 0), 0) : 0;
  const setL = (i: number, k: string, v: string) => setEd({ ...ed, detalles: ed.detalles.map((d: any, j: number) => (j === i ? { ...d, [k]: v } : d)) });

  async function guardar(estado?: string) {
    const body = { ...ed, id: ed.id || undefined, estado: estado ?? ed.estado, detalles: ed.detalles.filter((d: any) => d.id_cuenta) };
    const r = await api("/api/contabilidad/libro-diario/guardar", { method: "POST", body });
    if (r.success) { setEd(null); cargar(); alerta(r.message, "success"); } else alerta(msgErr(r), "danger");
  }
  async function accion(a: "aprobar" | "anular", id: number) {
    const r = await api(`/api/contabilidad/libro-diario/${a}/${id}`, { method: "POST" });
    if (r.success) { setEd(null); cargar(); alerta(r.message, "success"); } else alerta(msgErr(r), "danger");
  }
  const abrir = (a: any) => setEd({ id: a.id, fecha: String(a.fecha).slice(0, 10), tipo_asiento: a.tipo_asiento, documento_referencia: a.documento_referencia || "", glosa: a.glosa, estado: a.estado,
    detalles: a.detalles.map((d: any) => ({ id_cuenta: String(d.id_cuenta), glosa_detalle: d.glosa_detalle || "", debe: Number(d.debe) ? String(d.debe) : "", haber: Number(d.haber) ? String(d.haber) : "" })) });
  const bloqueado = ed && ed.id && ed.estado !== "BORRADOR";

  return (
    <div className="fz-page">
      <div className="fz-head"><h2><i className="fas fa-book" /> Libro Diario</h2><button className="fz-btn" onClick={() => setEd(NUEVO())}><i className="fas fa-plus" /> Nuevo</button></div>
      <div className="fz-card"><div className="fz-filters">
        <div className="fz-fld"><label>Desde</label><input type="date" value={f.desde} onChange={(e) => setF({ ...f, desde: e.target.value })} /></div>
        <div className="fz-fld"><label>Hasta</label><input type="date" value={f.hasta} onChange={(e) => setF({ ...f, hasta: e.target.value })} /></div>
        <div className="fz-fld"><label>Tipo</label><select value={f.tipo} onChange={(e) => setF({ ...f, tipo: e.target.value })}><option value="">Todos</option><option value="APERTURA">Apertura</option><option value="DIARIO">Diario</option><option value="AJUSTE">Ajuste</option><option value="CIERRE">Cierre</option></select></div>
        <div className="fz-fld"><label>Estado</label><select value={f.estado} onChange={(e) => setF({ ...f, estado: e.target.value })}><option value="">Todos</option><option value="BORRADOR">Borrador</option><option value="APROBADO">Aprobado</option><option value="ANULADO">Anulado</option></select></div>
        <button className="fz-btn" onClick={cargar}>Filtrar</button></div>
        <table className="fz-table"><thead><tr><th>Nro. Asiento</th><th>Fecha</th><th>Tipo</th><th>Glosa</th><th>Referencia</th><th className="fz-r">Debe</th><th className="fz-r">Haber</th><th>Estado</th><th /></tr></thead>
          <tbody>{!asientos.length ? <tr><td colSpan={9} className="fz-empty">Sin asientos</td></tr> : asientos.map((a) => <tr key={a.id}><td><b>{a.numero_asiento}</b></td><td>{String(a.fecha).slice(0, 10)}</td><td>{a.tipo_asiento}</td><td>{a.glosa}</td><td>{a.documento_referencia || "—"}</td>
            <td className="fz-r">{fmt(a.total_debe)}</td><td className="fz-r">{fmt(a.total_haber)}</td><td><Badge v={a.estado} /></td><td><button className="fz-btn sm" onClick={() => abrir(a)}>Ver</button></td></tr>)}</tbody></table></div>
      {ed && <Modal titulo={ed.id ? "Asiento" : "Nuevo Asiento"} clase="prim" ancho={900} onClose={() => setEd(null)}
        pie={<>{ed.id && ed.estado === "BORRADOR" && <button className="fz-btn ok" onClick={() => accion("aprobar", ed.id)}>Aprobar</button>}{ed.id && ed.estado !== "ANULADO" && <button className="fz-btn bad" onClick={() => accion("anular", ed.id)}>Anular</button>}
          {!bloqueado && <button className="fz-btn" onClick={() => guardar()}>Guardar</button>}</>}>
        <div className="fz-row"><div className="f"><label>Fecha *</label><input type="date" disabled={bloqueado} value={ed.fecha} onChange={(e) => setEd({ ...ed, fecha: e.target.value })} /></div>
          <div className="f"><label>Tipo</label><select disabled={bloqueado} value={ed.tipo_asiento} onChange={(e) => setEd({ ...ed, tipo_asiento: e.target.value })}><option value="DIARIO">Diario</option><option value="APERTURA">Apertura</option><option value="AJUSTE">Ajuste</option><option value="CIERRE">Cierre</option></select></div>
          <div className="f"><label>Doc. Referencia</label><input disabled={bloqueado} value={ed.documento_referencia} onChange={(e) => setEd({ ...ed, documento_referencia: e.target.value })} /></div></div>
        <div className="f"><label>Glosa / Descripción *</label><input disabled={bloqueado} value={ed.glosa} onChange={(e) => setEd({ ...ed, glosa: e.target.value })} /></div>
        <table className="fz-table"><thead><tr><th>Cuenta</th><th>Detalle</th><th>Debe</th><th>Haber</th><th /></tr></thead><tbody>
          {ed.detalles.map((d: any, i: number) => <tr key={i}><td><select disabled={bloqueado} value={d.id_cuenta} onChange={(e) => setL(i, "id_cuenta", e.target.value)}><option value="">Seleccionar...</option>{cuentas.map((c) => <option key={c.id} value={c.id}>{c.codigo} - {c.nombre}</option>)}</select></td>
            <td><input disabled={bloqueado} value={d.glosa_detalle} onChange={(e) => setL(i, "glosa_detalle", e.target.value)} /></td>
            <td><input type="number" step="0.01" min="0" disabled={bloqueado} value={d.debe} onChange={(e) => setL(i, "debe", e.target.value)} /></td><td><input type="number" step="0.01" min="0" disabled={bloqueado} value={d.haber} onChange={(e) => setL(i, "haber", e.target.value)} /></td>
            <td>{!bloqueado && ed.detalles.length > 2 && <button className="fz-btn bad sm" onClick={() => setEd({ ...ed, detalles: ed.detalles.filter((_: any, j: number) => j !== i) })}>×</button>}</td></tr>)}
          <tr><td colSpan={2}><b>Totales</b></td><td><b>{fmt(td)}</b></td><td><b className={Math.abs(td - th) > 0.01 ? "neg" : "pos"}>{fmt(th)}</b></td><td /></tr></tbody></table>
        {!bloqueado && <button className="fz-btn sec sm" style={{ marginTop: 8 }} onClick={() => setEd({ ...ed, detalles: [...ed.detalles, linea()] })}><i className="fas fa-plus" /> Agregar línea</button>}</Modal>}
    </div>);
}
export default function LibroDiario() { return <Alertas><Inner /></Alertas>; }
