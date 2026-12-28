"use client";
import JTabla from "@/components/comunes/JTabla";
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useState } from "react";
import { Alertas, Badge, api, fmt, msgErr, useAlerta } from "../ui";

function Inner() {
  const alerta = useAlerta();
  const [tab, setTab] = useState<"mayor" | "balance">("mayor");
  const [cuentas, setCuentas] = useState<any[]>([]); const [f, setF] = useState({ cuenta: "", desde: "", hasta: "" }); const [mayor, setMayor] = useState<any>(null);
  const [bal, setBal] = useState<any[] | null>(null); const [b, setB] = useState({ desde: "", hasta: "" });
  useEffect(() => { api("/api/contabilidad/plan-cuentas/detalle").then((d) => setCuentas(d.cuentas || [])); }, []);
  async function consultar() {
    if (!f.cuenta) return alerta("Seleccione una cuenta", "warning");
    const r = await api(`/api/contabilidad/libro-mayor?id_cuenta=${f.cuenta}&fecha_desde=${f.desde}&fecha_hasta=${f.hasta}`);
    if (r.success) setMayor(r); else alerta(msgErr(r), "danger");
  }
  async function balance() {
    const r = await api(`/api/contabilidad/balance-sumas-saldos?fecha_desde=${b.desde}&fecha_hasta=${b.hasta}`);
    if (r.success === false) return alerta(msgErr(r), "danger");
    setBal(r.balance || []);
  }
  const sum = (k: string) => (bal || []).reduce((s, x) => s + Number(x[k]), 0);
  return (
    <div className="fz-page">
      <div className="fz-head"><h2><i className="fas fa-book-open" /> Libro Mayor</h2></div>
      <div role="tablist" style={{ display: "flex", gap: 4, marginBottom: 12, flexWrap: "wrap" }}>
        {([["mayor", "Libro Mayor", "fa-book-open"], ["balance", "Balance de Sumas y Saldos", "fa-balance-scale"]] as const).map(([k, t, i]) =>
          <button key={k} role="tab" aria-selected={tab === k} className={"fz-btn" + (tab === k ? "" : " sec")} onClick={() => setTab(k)}><i className={"fas " + i} /> {t}</button>)}
      </div>
      {tab === "mayor" && <div className="fz-card"><div className="fz-filters">
        <div className="fz-fld"><label>Cuenta</label><select style={{ minWidth: 260 }} value={f.cuenta} onChange={(e) => setF({ ...f, cuenta: e.target.value })}><option value="">Seleccionar cuenta...</option>{cuentas.map((c) => <option key={c.id} value={c.id}>{c.codigo} - {c.nombre}</option>)}</select></div>
        <div className="fz-fld"><label>Desde</label><input type="date" value={f.desde} onChange={(e) => setF({ ...f, desde: e.target.value })} /></div>
        <div className="fz-fld"><label>Hasta</label><input type="date" value={f.hasta} onChange={(e) => setF({ ...f, hasta: e.target.value })} /></div><button className="fz-btn" onClick={consultar}><i className="fas fa-search" /> Consultar</button></div>
        {mayor && <>
          <div style={{ display: "flex", gap: 24, flexWrap: "wrap", alignItems: "center", padding: "10px 16px", borderBottom: "1px solid #e6e6e6" }}>
            <div><small>Código</small><br /><b>{mayor.cuenta.codigo}</b></div>
            <div><small>Cuenta</small><br /><b>{mayor.cuenta.nombre}</b></div>
            <div><small>Tipo</small><br /><Badge v={mayor.cuenta.tipo} /></div>
            <div><small>Naturaleza</small><br /><b>{mayor.cuenta.naturaleza}</b></div>
            {Number(mayor.saldo_anterior) !== 0 && <div><small>Saldo anterior</small><br /><b>{fmt(mayor.saldo_anterior)} Bs</b></div>}
            <div style={{ marginLeft: "auto", textAlign: "right" }}><small>Saldo</small><br /><b className={Number(mayor.saldo_final) >= 0 ? "pos" : "neg"}>{fmt(mayor.saldo_final)} Bs</b></div>
          </div>
          {mayor.movimientos.length ? <JTabla informe={{ titulo: "Libro mayor", resumen: { "Cuenta": mayor.cuenta.codigo + " - " + mayor.cuenta.nombre, "Desde": f.desde || "Todo", "Hasta": f.hasta || "Hoy", "Saldo anterior": fmt(mayor.saldo_anterior), "Saldo": fmt(mayor.saldo_final) } }} clave="finanzas_libro_mayor" cols={[{ titulo: "Fecha", w: 100 }, { titulo: "Nro. Asiento", w: 110 }, { titulo: "Glosa", w: 320 }, { titulo: "Debe", w: 110, align: "right" }, { titulo: "Haber", w: 110, align: "right" }, { titulo: "Saldo", w: 110, align: "right" }]}
            rows={[...mayor.movimientos.map((m: any) => [m.fecha, m.numero_asiento, m.glosa_detalle || m.glosa, fmt(m.debe), fmt(m.haber), fmt(m.saldo)]),
              ["", "", <b key="t">TOTALES:</b>, <b key="d">{fmt(mayor.total_debe)}</b>, <b key="h">{fmt(mayor.total_haber)}</b>, <b key="s">{fmt(mayor.saldo_final)} Bs</b>]]} />
            : <p style={{ padding: 20, textAlign: "center", color: "#888" }}>No hay movimientos para esta cuenta en el período</p>}
        </>}</div>}
      {tab === "balance" && <div className="fz-card"><div className="fz-filters">
        <div className="fz-fld"><label>Desde</label><input type="date" value={b.desde} onChange={(e) => setB({ ...b, desde: e.target.value })} /></div>
        <div className="fz-fld"><label>Hasta</label><input type="date" value={b.hasta} onChange={(e) => setB({ ...b, hasta: e.target.value })} /></div><button className="fz-btn" onClick={balance}><i className="fas fa-search" /> Consultar Balance</button></div>
        {bal && (bal.length ? <JTabla informe={{ titulo: "Balance de sumas y saldos", resumen: { "Desde": b.desde || "Todo", "Hasta": b.hasta || "Hoy" } }} clave="finanzas_balance_sumas" cols={[{ titulo: "Código", w: 100 }, { titulo: "Cuenta" }, { titulo: "Tipo", w: 110 }, { titulo: "Total Debe", w: 110, align: "right" }, { titulo: "Total Haber", w: 110, align: "right" }, { titulo: "Saldo Deudor", w: 120, align: "right" }, { titulo: "Saldo Acreedor", w: 120, align: "right" }]}
          rows={[...bal.map((x) => [x.codigo, x.nombre, x.tipo, fmt(x.total_debe), fmt(x.total_haber), Number(x.saldo_deudor) > 0 ? fmt(x.saldo_deudor) : "", Number(x.saldo_acreedor) > 0 ? fmt(x.saldo_acreedor) : ""]),
            ["", <b key="t">TOTALES:</b>, "", ...["total_debe", "total_haber", "saldo_deudor", "saldo_acreedor"].map((k) => <b key={k}>{fmt(sum(k))}</b>)]]} />
          : <p style={{ padding: 20, textAlign: "center", color: "#888" }}>No hay movimientos contables en el período</p>)}</div>}
    </div>);
}
export default function LibroMayor() { return <Alertas><Inner /></Alertas>; }
