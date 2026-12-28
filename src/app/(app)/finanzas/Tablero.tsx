"use client";
import BotonesExportar from "@/components/comunes/BotonesExportar";
import JTabla from "@/components/comunes/JTabla";
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useCallback, useEffect, useState } from "react";
import { Alertas, api, fmt, hoy, inicioMes, msgErr, useAlerta } from "./ui";

const bs = (v: unknown) => "Bs " + fmt(v);

function Inner() {
  const alerta = useAlerta();
  const [f, setF] = useState({ desde: inicioMes(), hasta: hoy() }); const [d, setD] = useState<any>(null);
  const cargar = useCallback(async (x: { desde: string; hasta: string }) => {
    const r = await api(`/api/finanzas/dashboard?fecha_desde=${x.desde}&fecha_hasta=${x.hasta}`);
    if (r.periodo) setD(r); else alerta(msgErr(r), "danger");
  }, [alerta]);
  // Solo al abrir; después se consulta con el botón, como en el original.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { cargar(f); }, [cargar]);

  const caja = (d?.saldos || []).find((s: any) => s.codigo === "1.1.01");
  const er = d?.estado_resultados || {};
  return (
    <div className="fz-page">
      <div className="fz-filters" style={{ padding: "0 0 12px" }}>
        <div className="fz-fld"><label>Desde</label><input type="date" value={f.desde} onChange={(e) => setF({ ...f, desde: e.target.value })} /></div>
        <div className="fz-fld"><label>Hasta</label><input type="date" value={f.hasta} onChange={(e) => setF({ ...f, hasta: e.target.value })} /></div>
        <button className="fz-btn" onClick={() => cargar(f)}><i className="fas fa-search" /> Consultar</button></div>
      {d && <BotonesExportar datos={() => ({ titulo: "Resumen financiero", resumen: { "Desde": f.desde, "Hasta": f.hasta, "Ingresos": bs(d.ingresos), "Egresos": bs(d.egresos), "Utilidad": bs(d.utilidad), "Saldo Caja": bs(caja?.saldo) }, secciones: [
        { titulo: "Saldos contables", cabeceras: ["Cuenta", "Código", "Saldo (Bs)"], filas: (d.saldos || []).map((s: any) => [s.nombre, s.codigo, bs(s.saldo)]) },
        { titulo: "Flujo de caja diario", cabeceras: ["Fecha", "Ingresos", "Egresos", "Neto"], filas: (d.flujo_diario || []).map((x: any) => [x.fecha, bs(x.ingresos), bs(x.egresos), bs(x.neto)]) },
        { titulo: "Estado de resultados", cabeceras: ["Grupo", "Código", "Cuenta", "Saldo (Bs)"], filas: [...([["INGRESO", "Ingresos"], ["COSTO", "Costos"], ["GASTO", "Gastos"]] as const).flatMap(([k, t]) => (er[k]?.items || []).map((i: any) => [t, i.codigo, i.nombre, bs(i.saldo)])), ["", "", "Utilidad neta", bs(er.utilidad_neta)]] }] })} />}
      <div className="fz-kpis">{[["Ingresos", d?.ingresos], ["Egresos", d?.egresos], ["Utilidad", d?.utilidad], ["Saldo Caja", caja?.saldo]].map(([t, v]) =>
        <div className="fz-kpi" key={String(t)}><div className="t">{t}</div><div className="v">{bs(v)}</div></div>)}</div>
      <div className="fz-card"><div className="fz-card-head"><span><i className="fas fa-building-columns" /> Saldos Contables</span></div>
        <JTabla clave="finanzas_tablero_saldos" alto={200} cols={[{ titulo: "Cuenta" }, { titulo: "Código", w: 100 }, { titulo: "Saldo (Bs)", w: 140, align: "right" }]}
          rows={(d?.saldos || []).map((s: any) => [s.nombre, s.codigo, bs(s.saldo)])} /></div>
      <div className="fz-card"><div className="fz-card-head"><span><i className="fas fa-chart-line" /> Flujo de Caja Diario</span></div>
        <JTabla clave="finanzas_tablero_flujo" alto={260} cols={[{ titulo: "Fecha", w: 110 }, { titulo: "Ingresos", w: 130, align: "right" }, { titulo: "Egresos", w: 130, align: "right" }, { titulo: "Neto", w: 130, align: "right" }]}
          rows={(d?.flujo_diario || []).map((x: any) => [x.fecha, bs(x.ingresos), bs(x.egresos), bs(x.neto)])} /></div>
      <div className="fz-card"><div className="fz-card-head"><span><i className="fas fa-clipboard-list" /> Estado de Resultados</span></div>
        <div className="fz-card-body">
          {([["INGRESO", "Ingresos"], ["COSTO", "Costos"], ["GASTO", "Gastos"]] as const).map(([k, t]) => er[k]?.items.length ? <div key={k}>
            <h4>{t}: {bs(er[k].total)}</h4>
            <JTabla clave={"finanzas_tablero_er_" + k} alto={180} cols={[{ titulo: "Código", w: 100 }, { titulo: "Cuenta" }, { titulo: "Saldo (Bs)", w: 140, align: "right" }]}
              rows={er[k].items.map((i: any) => [i.codigo, i.nombre, bs(i.saldo)])} /></div> : null)}
          <p><b>Utilidad Neta: {bs(er.utilidad_neta)}</b></p></div></div>
    </div>);
}
export default function Tablero() { return <Alertas><Inner /></Alertas>; }
