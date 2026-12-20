"use client";
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useCallback, useEffect, useState } from "react";
import { Alertas, api, fmt, hoy, inicioMes } from "../ui";

function Inner() {
  const [f, setF] = useState({ desde: inicioMes(), hasta: hoy() }); const [r, setR] = useState<any>(null); const [mov, setMov] = useState<any>(null);
  const cargar = useCallback(async () => { setR(await api(`/api/impuestos/resumen?fecha_desde=${f.desde}&fecha_hasta=${f.hasta}`)); setMov(null); }, [f]);
  useEffect(() => { cargar(); }, [cargar]);
  async function ver(codigo: string) { setMov(await api(`/api/impuestos/movimientos?codigo_cuenta=${codigo}&fecha_desde=${f.desde}&fecha_hasta=${f.hasta}`)); }
  return (
    <div className="fz-page">
      <div className="fz-head"><h2><i className="fas fa-percent" /> Impuestos</h2></div>
      <div className="fz-card"><div className="fz-filters"><div className="fz-fld"><label>Desde</label><input type="date" value={f.desde} onChange={(e) => setF({ ...f, desde: e.target.value })} /></div>
        <div className="fz-fld"><label>Hasta</label><input type="date" value={f.hasta} onChange={(e) => setF({ ...f, hasta: e.target.value })} /></div><button className="fz-btn" onClick={cargar}>Consultar</button></div></div>
      {r && <><div className="fz-kpis">{[["Débito fiscal", r.debito_fiscal], ["Crédito fiscal", r.credito_fiscal], ["IVA a pagar", r.iva_a_pagar], ["Crédito a favor", r.credito_favor], ["IT a pagar", r.it_a_pagar]].map(([t, v]) =>
        <div className="fz-kpi" key={String(t)}><div className="t">{t}</div><div className="v">Bs {fmt(v)}</div></div>)}</div>
        <div className="fz-card"><table className="fz-table"><thead><tr><th>Código</th><th>Cuenta</th><th className="fz-r">Debe</th><th className="fz-r">Haber</th><th className="fz-r">Saldo</th><th /></tr></thead><tbody>
          {(r.cuentas || []).map((c: any) => <tr key={c.codigo}><td>{c.codigo}</td><td>{c.nombre}{!c.existe && " (no existe)"}</td><td className="fz-r">{fmt(c.total_debe)}</td><td className="fz-r">{fmt(c.total_haber)}</td><td className="fz-r"><b>{fmt(c.saldo)}</b></td><td>{c.existe && <button className="fz-btn sm" onClick={() => ver(c.codigo)}>Movimientos</button>}</td></tr>)}</tbody></table></div></>}
      {mov?.movimientos && <div className="fz-card"><div className="fz-card-head">Movimientos — {mov.cuenta?.codigo} {mov.cuenta?.nombre}</div><table className="fz-table"><thead><tr><th>Fecha</th><th>Asiento</th><th>Glosa</th><th>Referencia</th><th className="fz-r">Debe</th><th className="fz-r">Haber</th></tr></thead><tbody>
        {mov.movimientos.map((m: any, i: number) => <tr key={i}><td>{m.fecha}</td><td>{m.asiento}</td><td>{m.glosa}</td><td>{m.referencia || "—"}</td><td className="fz-r">{fmt(m.debe)}</td><td className="fz-r">{fmt(m.haber)}</td></tr>)}</tbody></table></div>}
    </div>);
}
export default function Impuestos() { return <Alertas><Inner /></Alertas>; }
