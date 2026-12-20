"use client";
/* eslint-disable @typescript-eslint/no-explicit-any */
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Alertas, Badge, Modal, api, fmt, hoy, inicioMes, msgErr, useAlerta } from "../ui";

function Inner() {
  const alerta = useAlerta();
  const [f, setF] = useState({ ini: inicioMes(), fin: hoy(), tipo: "" });
  const [movs, setMovs] = useState<any[]>([]); const [st, setSt] = useState<any>({});
  const [imp, setImp] = useState(false); const [cuenta, setCuenta] = useState(""); const [archivo, setArchivo] = useState<File | null>(null);
  const [vinc, setVinc] = useState<any>(null);
  const cargar = useCallback(async () => {
    const d = await api(`/api/conciliacion-bancaria?fecha_inicio=${f.ini}&fecha_fin=${f.fin}&tipo=${f.tipo}`);
    setMovs(d.movimientos?.data || []); setSt(d.estadisticas || {});
  }, [f]);
  useEffect(() => { cargar(); }, [cargar]);

  async function importar() {
    if (!archivo || !cuenta) return alerta("Indique cuenta y archivo CSV", "warning");
    const fd = new FormData(); fd.append("archivo", archivo); fd.append("numero_cuenta", cuenta);
    const r = await api("/api/conciliacion-bancaria/importar-csv", { method: "POST", form: fd });
    if (r.success) { setImp(false); cargar(); alerta(r.mensaje, "success"); } else alerta(msgErr(r), "danger");
  }
  async function reconciliar() {
    const r = await api("/api/conciliacion-bancaria/reconciliar", { method: "POST", body: { fecha_inicio: f.ini, fecha_fin: f.fin } });
    if (r.success) { alerta(`Conciliados: ${r.resultado.conciliados} · Pendientes: ${r.resultado.pendientes}`, "success"); cargar(); } else alerta(msgErr(r), "danger");
  }
  async function vincular() {
    const body = { id_movimiento_banco: vinc.m.id, ...(vinc.tipo === "factura" ? { id_factura: Number(vinc.doc) } : { id_compra: Number(vinc.doc) }) };
    const r = await api(`/api/conciliacion-bancaria/${vinc.m.id}/vincular`, { method: "POST", body });
    if (r.success) { setVinc(null); cargar(); alerta("Documento vinculado", "success"); } else alerta(msgErr(r), "danger");
  }
  return (
    <div className="fz-page">
      <div className="fz-head"><h2><i className="fas fa-balance-scale" /> Conciliación Bancaria</h2>
        <div style={{ display: "flex", gap: 8 }}><button className="fz-btn" onClick={() => setImp(true)}><i className="fas fa-upload" /> Importar</button><button className="fz-btn ok" onClick={reconciliar}>Conciliar</button>
          <a className="fz-btn sec" style={{ textDecoration: "none" }} href={`/api/conciliacion-bancaria/export/csv?fecha_inicio=${f.ini}&fecha_fin=${f.fin}`}>Exportar</a>
          <Link className="fz-btn sec" style={{ textDecoration: "none" }} href="/finanzas/conciliacion-bancaria/historial">Historial</Link></div></div>
      <div className="fz-kpis">{[["Movimientos", st.total_movimientos], ["Conciliados", st.conciliados], ["Pendientes", st.pendientes], ["Depósitos", fmt(st.depositos)], ["Retiros", fmt(st.retiros)]].map(([t, v]) => <div className="fz-kpi" key={String(t)}><div className="t">{t}</div><div className="v">{v ?? 0}</div></div>)}</div>
      <div className="fz-card"><div className="fz-card-head">Filtros</div><div className="fz-filters">
        <div className="fz-fld"><label>Fecha Inicio</label><input type="date" value={f.ini} onChange={(e) => setF({ ...f, ini: e.target.value })} /></div>
        <div className="fz-fld"><label>Fecha Fin</label><input type="date" value={f.fin} onChange={(e) => setF({ ...f, fin: e.target.value })} /></div>
        <div className="fz-fld"><label>Tipo</label><select value={f.tipo} onChange={(e) => setF({ ...f, tipo: e.target.value })}><option value="">Todos</option><option value="DEPOSITO">Depósitos</option><option value="RETIRO">Retiros</option></select></div></div></div>
      <div className="fz-card"><div className="fz-card-head">Movimientos Bancarios</div><div style={{ overflowX: "auto" }}><table className="fz-table"><thead><tr><th>Fecha</th><th>Tipo</th><th>Número Transacción</th><th>Descripción</th><th className="fz-r">Monto</th><th>Documento</th><th>Estado</th><th>Acciones</th></tr></thead>
        <tbody>{!movs.length ? <tr><td colSpan={8} className="fz-empty">Sin movimientos</td></tr> : movs.map((m) => { const c = m.conciliaciones?.[0]; return (
          <tr key={m.id}><td>{m.fecha_movimiento}</td><td>{m.tipo}</td><td>{m.numero_transaccion}</td><td>{m.descripcion}</td><td className="fz-r">{fmt(m.monto)}</td>
            <td>{c ? (c.id_factura ? "Fact#" + c.id_factura : c.id_compra ? "Comp#" + c.id_compra : "—") : "—"}</td><td><Badge v={c?.estado || "PENDIENTE"} /></td>
            <td>{c && <a className="fz-btn sec sm" style={{ textDecoration: "none", marginRight: 4 }} target="_blank" href={`/finanzas/imprimir/conciliacion/${c.id}`}>Imprimir</a>}<button className="fz-btn sm" onClick={() => setVinc({ m, tipo: m.tipo === "DEPOSITO" ? "factura" : "compra", doc: "" })}>Vincular</button></td></tr>); })}</tbody></table></div></div>
      {imp && <Modal titulo="Importar Movimientos Bancarios" clase="prim" onClose={() => setImp(false)} pie={<><button className="fz-btn sec" onClick={() => setImp(false)}>Cancelar</button><button className="fz-btn" onClick={importar}>Importar</button></>}>
        <div className="f"><label>Número de Cuenta</label><input value={cuenta} onChange={(e) => setCuenta(e.target.value)} /></div>
        <div className="f"><label>Archivo CSV</label><input type="file" accept=".csv,.txt" onChange={(e) => setArchivo(e.target.files?.[0] ?? null)} /></div>
        <small>Columnas: transacción, descripción, monto, tipo (DEPOSITO/RETIRO), fecha.</small></Modal>}
      {vinc && <Modal titulo="Vincular Documento" clase="prim" onClose={() => setVinc(null)} pie={<><button className="fz-btn sec" onClick={() => setVinc(null)}>Cancelar</button><button className="fz-btn" onClick={vincular}>Vincular</button></>}>
        <div className="f"><label>Tipo de Documento</label><select value={vinc.tipo} onChange={(e) => setVinc({ ...vinc, tipo: e.target.value })}><option value="factura">Factura</option><option value="compra">Compra</option></select></div>
        <div className="f"><label>Documento (ID)</label><input type="number" value={vinc.doc} onChange={(e) => setVinc({ ...vinc, doc: e.target.value })} /></div></Modal>}
    </div>);
}
export default function Conciliacion() { return <Alertas><Inner /></Alertas>; }
