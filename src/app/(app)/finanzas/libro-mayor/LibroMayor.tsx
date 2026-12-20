"use client";
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useState } from "react";
import { Alertas, api, fmt, msgErr, useAlerta } from "../ui";

function Inner() {
  const alerta = useAlerta();
  const [cuentas, setCuentas] = useState<any[]>([]); const [f, setF] = useState({ cuenta: "", desde: "", hasta: "" }); const [mayor, setMayor] = useState<any>(null);
  const [bal, setBal] = useState<any[] | null>(null); const [b, setB] = useState({ desde: "", hasta: "" });
  useEffect(() => { api("/api/contabilidad/plan-cuentas/detalle").then((d) => setCuentas(d.cuentas || [])); }, []);
  async function consultar() {
    if (!f.cuenta) return alerta("Seleccione una cuenta", "warning");
    const r = await api(`/api/contabilidad/libro-mayor?id_cuenta=${f.cuenta}&fecha_desde=${f.desde}&fecha_hasta=${f.hasta}`);
    if (r.success) setMayor(r); else alerta(msgErr(r), "danger");
  }
  async function balance() { const r = await api(`/api/contabilidad/balance-sumas-saldos?fecha_desde=${b.desde}&fecha_hasta=${b.hasta}`); setBal(r.balance || []); }
  const sum = (k: string) => (bal || []).reduce((s, x) => s + Number(x[k]), 0);
  return (
    <div className="fz-page">
      <div className="fz-head"><h2><i className="fas fa-book-open" /> Libro Mayor</h2></div>
      <div className="fz-card"><div className="fz-filters">
        <div className="fz-fld"><label>Cuenta</label><select style={{ minWidth: 260 }} value={f.cuenta} onChange={(e) => setF({ ...f, cuenta: e.target.value })}><option value="">Seleccionar cuenta...</option>{cuentas.map((c) => <option key={c.id} value={c.id}>{c.codigo} - {c.nombre}</option>)}</select></div>
        <div className="fz-fld"><label>Desde</label><input type="date" value={f.desde} onChange={(e) => setF({ ...f, desde: e.target.value })} /></div>
        <div className="fz-fld"><label>Hasta</label><input type="date" value={f.hasta} onChange={(e) => setF({ ...f, hasta: e.target.value })} /></div><button className="fz-btn" onClick={consultar}>Consultar</button></div>
        {mayor && <table className="fz-table"><thead><tr><th>Fecha</th><th>Asiento</th><th>Glosa</th><th className="fz-r">Debe</th><th className="fz-r">Haber</th><th className="fz-r">Saldo</th></tr></thead><tbody>
          {mayor.movimientos.map((m: any) => <tr key={m.id}><td>{m.fecha}</td><td>{m.numero_asiento}</td><td>{m.glosa_detalle || m.glosa}</td><td className="fz-r">{fmt(m.debe)}</td><td className="fz-r">{fmt(m.haber)}</td><td className="fz-r">{fmt(m.saldo)}</td></tr>)}
          <tr><td colSpan={3}><b>Totales — {mayor.cuenta.codigo} {mayor.cuenta.nombre}</b></td><td className="fz-r"><b>{fmt(mayor.total_debe)}</b></td><td className="fz-r"><b>{fmt(mayor.total_haber)}</b></td><td className="fz-r"><b>{fmt(mayor.saldo_final)}</b></td></tr></tbody></table>}</div>
      <div className="fz-card"><div className="fz-card-head">Balance de Sumas y Saldos</div><div className="fz-filters">
        <div className="fz-fld"><label>Desde</label><input type="date" value={b.desde} onChange={(e) => setB({ ...b, desde: e.target.value })} /></div>
        <div className="fz-fld"><label>Hasta</label><input type="date" value={b.hasta} onChange={(e) => setB({ ...b, hasta: e.target.value })} /></div><button className="fz-btn" onClick={balance}>Consultar</button></div>
        {bal && <table className="fz-table"><thead><tr><th>Código</th><th>Cuenta</th><th>Tipo</th><th className="fz-r">Debe</th><th className="fz-r">Haber</th><th className="fz-r">Saldo Deudor</th><th className="fz-r">Saldo Acreedor</th></tr></thead><tbody>
          {bal.map((x) => <tr key={x.id}><td>{x.codigo}</td><td>{x.nombre}</td><td>{x.tipo}</td><td className="fz-r">{fmt(x.total_debe)}</td><td className="fz-r">{fmt(x.total_haber)}</td><td className="fz-r">{fmt(x.saldo_deudor)}</td><td className="fz-r">{fmt(x.saldo_acreedor)}</td></tr>)}
          <tr><td colSpan={3}><b>Totales</b></td>{["total_debe", "total_haber", "saldo_deudor", "saldo_acreedor"].map((k) => <td key={k} className="fz-r"><b>{fmt(sum(k))}</b></td>)}</tr></tbody></table>}</div>
    </div>);
}
export default function LibroMayor() { return <Alertas><Inner /></Alertas>; }
