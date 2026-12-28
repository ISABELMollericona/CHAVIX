"use client";
import JTabla from "@/components/comunes/JTabla";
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
        <div className="fz-card"><JTabla informe={{ titulo: "Impuestos", resumen: { "Desde": f.desde, "Hasta": f.hasta, "Débito fiscal": fmt(r.debito_fiscal), "Crédito fiscal": fmt(r.credito_fiscal), "IVA a pagar": fmt(r.iva_a_pagar), "Crédito a favor": fmt(r.credito_favor), "IT a pagar": fmt(r.it_a_pagar) } }} clave="finanzas_impuestos" cols={[{ titulo: "Código", w: 100 }, { titulo: "Cuenta" }, { titulo: "Debe", w: 110, align: "right" }, { titulo: "Haber", w: 110, align: "right" }, { titulo: "Saldo", w: 110, align: "right" }, { titulo: "", w: 120 }]}
          rows={(r.cuentas || []).map((c: any) => [c.codigo, c.nombre + (!c.existe ? " (no existe)" : ""), fmt(c.total_debe), fmt(c.total_haber), <b key="s">{fmt(c.saldo)}</b>, c.existe && <button key="m" className="fz-btn sm" onClick={() => ver(c.codigo)}>Movimientos</button>])} /></div></>}
      {mov?.movimientos && <div className="fz-card"><div className="fz-card-head">Movimientos — {mov.cuenta?.codigo} {mov.cuenta?.nombre}</div><JTabla informe={{ titulo: "Impuestos - movimientos", resumen: { "Cuenta": `${mov.cuenta?.codigo} ${mov.cuenta?.nombre}`, "Desde": f.desde, "Hasta": f.hasta } }} clave="finanzas_impuestos_mov" cols={[{ titulo: "Fecha", w: 110 }, { titulo: "Asiento", w: 110 }, { titulo: "Glosa" }, { titulo: "Referencia" }, { titulo: "Debe", w: 110, align: "right" }, { titulo: "Haber", w: 110, align: "right" }]}
          rows={mov.movimientos.map((m: any) => [m.fecha, m.asiento, m.glosa, m.referencia || "—", fmt(m.debe), fmt(m.haber)])} /></div>}
    </div>);
}
export default function Impuestos() { return <Alertas><Inner /></Alertas>; }
