"use client";
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useCallback, useEffect, useState } from "react";
import { Alertas, Badge, Modal, api, fmt, hoy, inicioMes, msgErr, useAlerta } from "../ui";

const CONCEPTOS = ["Transporte", "Alimentación", "Papelería", "Servicios", "Reparaciones", "Limpieza", "Otros"];

function Inner() {
  const alerta = useAlerta();
  const [f, setF] = useState({ estado: "", desde: inicioMes(), hasta: hoy() });
  const [rows, setRows] = useState<any[]>([]); const [tot, setTot] = useState<any>({}); const [rep, setRep] = useState<any>(null);
  const [nuevo, setNuevo] = useState<any>(null); const [accion, setAccion] = useState<{ tipo: "gasto" | "aprobar" | "rechazar"; c: any; v: string; obs: string } | null>(null);
  const cargar = useCallback(async () => {
    const d = await api(`/api/finanzas/caja-chica/listar?estado=${f.estado}&fecha_desde=${f.desde}&fecha_hasta=${f.hasta}`);
    setRows(d.cajaChica?.data || []); setTot(d.totales || {});
  }, [f]);
  useEffect(() => { cargar(); }, [cargar]);

  async function solicitar() {
    if (!nuevo.monto_fondo || !nuevo.beneficiario || !nuevo.concepto) return alerta("Complete los campos obligatorios", "warning");
    const r = await api("/api/finanzas/caja-chica/solicitar", { method: "POST", body: nuevo });
    if (r.success) { setNuevo(null); cargar(); alerta("Solicitud registrada", "success"); } else alerta(msgErr(r), "danger");
  }
  async function ejecutar() {
    if (!accion) return; const { tipo, c, v, obs } = accion;
    const body = tipo === "gasto" ? { monto_gasto: parseFloat(v), observaciones: obs || null } : { observaciones: obs || null };
    const r = await api(`/api/finanzas/caja-chica/${c.id}/${tipo === "gasto" ? "registrar-gasto" : tipo}`, { method: "PUT", body });
    if (r.success) { setAccion(null); cargar(); alerta("Operación realizada", "success"); } else alerta(msgErr(r), "danger");
  }
  async function reporte() { setRep(await api(`/api/finanzas/caja-chica/reporte?fecha_desde=${f.desde}&fecha_hasta=${f.hasta}`)); }
  const sn = (k: string) => (e: any) => setNuevo({ ...nuevo, [k]: e.target.value });

  return (
    <div className="fz-page">
      <div className="fz-head"><h2><i className="fas fa-wallet" /> Caja Chica</h2><button className="fz-btn" onClick={() => setNuevo({ numero_comprobante: "", monto_fondo: "", beneficiario: "", concepto: "", observaciones: "" })}><i className="fas fa-plus-circle" /> Solicitar</button></div>
      <div className="fz-kpis">{[["Solicitado", tot.solicitado], ["Aprobado", tot.aprobado], ["Pagado (gastado)", tot.pagado]].map(([t, v]) => <div className="fz-kpi" key={String(t)}><div className="t">{t}</div><div className="v">${fmt(v)}</div></div>)}</div>
      <div className="fz-card"><div className="fz-filters">
        <div className="fz-fld"><label>Estado</label><select value={f.estado} onChange={(e) => setF({ ...f, estado: e.target.value })}><option value="">Todos</option><option value="PENDIENTE">Pendiente</option><option value="APROBADO">Aprobado</option><option value="PAGADO">Pagado</option><option value="RECHAZADO">Rechazado</option></select></div>
        <div className="fz-fld"><label>Desde</label><input type="date" value={f.desde} onChange={(e) => setF({ ...f, desde: e.target.value })} /></div>
        <div className="fz-fld"><label>Hasta</label><input type="date" value={f.hasta} onChange={(e) => setF({ ...f, hasta: e.target.value })} /></div>
        <button className="fz-btn" onClick={cargar}>Buscar</button><button className="fz-btn sec" onClick={reporte}>Reporte</button></div>
        <div style={{ overflowX: "auto" }}><table className="fz-table"><thead><tr><th>#</th><th>Comprobante</th><th>Usuario</th><th>Beneficiario</th><th>Concepto</th><th className="fz-r">Fondo</th><th className="fz-r">Gasto</th><th>Estado</th><th>Acciones</th></tr></thead>
          <tbody>{!rows.length ? <tr><td colSpan={9} className="fz-empty"><i className="fas fa-inbox" /> Sin registros</td></tr> : rows.map((c) => <tr key={c.id}>
            <td>{c.id}</td><td>{c.numero_comprobante || "—"}</td><td>{c.usuario?.nombre || "—"}</td><td>{c.beneficiario}</td><td>{c.concepto}</td><td className="fz-r">${fmt(c.monto_fondo)}</td>
            <td className="fz-r">{c.monto_gasto != null ? "$" + fmt(c.monto_gasto) : "—"}</td><td><Badge v={c.estado} /></td>
            <td style={{ display: "flex", gap: 4 }}>
              {c.estado === "PENDIENTE" && <><button className="fz-btn ok sm" onClick={() => setAccion({ tipo: "aprobar", c, v: "", obs: "" })}>Aprobar</button><button className="fz-btn bad sm" onClick={() => setAccion({ tipo: "rechazar", c, v: "", obs: "" })}>Rechazar</button></>}
              <a className="fz-btn sec sm" style={{ textDecoration: "none" }} target="_blank" href={`/finanzas/imprimir/caja-chica/${c.id}`}>Imprimir</a>{c.estado === "APROBADO" && <button className="fz-btn sm" onClick={() => setAccion({ tipo: "gasto", c, v: "", obs: "" })}>Registrar gasto</button>}</td></tr>)}</tbody></table></div></div>
      {nuevo && <Modal titulo="Solicitar Caja Chica" icono="fa-wallet" clase="prim" onClose={() => setNuevo(null)} pie={<><button className="fz-btn sec" onClick={() => setNuevo(null)}>Cancelar</button><button className="fz-btn" onClick={solicitar}>Solicitar</button></>}>
        <div className="f"><label>Número de Comprobante</label><input value={nuevo.numero_comprobante} onChange={sn("numero_comprobante")} /></div>
        <div className="f"><label>Monto del fondo *</label><input type="number" min="1" step="0.01" value={nuevo.monto_fondo} onChange={sn("monto_fondo")} /></div>
        <div className="f"><label>Beneficiario *</label><input value={nuevo.beneficiario} onChange={sn("beneficiario")} /></div>
        <div className="f"><label>Concepto *</label><select value={nuevo.concepto} onChange={sn("concepto")}><option value="">Seleccionar...</option>{CONCEPTOS.map((c) => <option key={c}>{c}</option>)}</select></div>
        <div className="f"><label>Observaciones</label><textarea rows={2} value={nuevo.observaciones} onChange={sn("observaciones")} /></div></Modal>}
      {accion && <Modal titulo={accion.tipo === "gasto" ? "Registrar gasto" : accion.tipo === "aprobar" ? "Aprobar solicitud" : "Rechazar solicitud"} clase="prim" onClose={() => setAccion(null)} pie={<><button className="fz-btn sec" onClick={() => setAccion(null)}>Cancelar</button><button className="fz-btn" onClick={ejecutar}>Aceptar</button></>}>
        {accion.tipo === "gasto" && <div className="f"><label>Monto del gasto (fondo ${fmt(accion.c.monto_fondo)})</label><input type="number" min="0.01" step="0.01" value={accion.v} onChange={(e) => setAccion({ ...accion, v: e.target.value })} /></div>}
        <div className="f"><label>{accion.tipo === "gasto" ? "Observaciones del Gasto" : "Observaciones"}{accion.tipo === "rechazar" ? " *" : ""}</label><textarea rows={3} value={accion.obs} onChange={(e) => setAccion({ ...accion, obs: e.target.value })} /></div></Modal>}
      {rep && <Modal titulo="Reporte de Caja Chica" clase="prim" ancho={700} onClose={() => setRep(null)}>
        <h4>Resumen por estado</h4><table className="fz-table"><thead><tr><th>Estado</th><th>Cantidad</th><th>Solicitado</th><th>Gastado</th></tr></thead><tbody>{(rep.resumen_por_estado || []).map((r: any) => <tr key={r.estado}><td>{r.estado}</td><td>{r.cantidad}</td><td>${fmt(r.solicitado)}</td><td>${fmt(r.gastado)}</td></tr>)}</tbody></table>
        <h4>Resumen por usuario</h4><table className="fz-table"><thead><tr><th>Usuario</th><th>Solicitudes</th><th>Solicitado</th><th>Gastado</th></tr></thead><tbody>{(rep.resumen_por_usuario || []).map((r: any) => <tr key={r.name}><td>{r.name}</td><td>{r.solicitudes}</td><td>${fmt(r.total_solicitado)}</td><td>${fmt(r.total_gastado)}</td></tr>)}</tbody></table></Modal>}
    </div>);
}
export default function CajaChica() { return <Alertas><Inner /></Alertas>; }
