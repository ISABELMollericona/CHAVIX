"use client";
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useState } from "react";
import { Badge, api, fecha, fmt } from "../../ui";

export default function Historial() {
  const [rows, setRows] = useState<any[]>([]);
  useEffect(() => { api("/api/conciliacion-bancaria/historial").then((d) => setRows(d.data || [])); }, []);
  return (
    <div className="fz-page"><div className="fz-head"><h2><i className="fas fa-history" /> Historial de Conciliaciones</h2></div>
      <div className="fz-card"><div style={{ overflowX: "auto" }}><table className="fz-table"><thead><tr><th>#</th><th>Fecha Conciliación</th><th>Movimiento Bancario</th><th className="fz-r">Monto</th><th>Documento</th><th>Estado</th><th className="fz-r">Diferencia</th><th>Usuario</th><th>Observación</th></tr></thead>
        <tbody>{!rows.length ? <tr><td colSpan={9} className="fz-empty">Sin registros</td></tr> : rows.map((c) => <tr key={c.id}><td>{c.id}</td><td>{fecha(c.fecha_conciliacion)}</td><td>{c.movimiento_bancario?.descripcion || "—"}</td>
          <td className="fz-r">{fmt(c.movimiento_bancario?.monto)}</td><td>{c.factura?.numero_factura || (c.id_compra ? "Comp#" + c.id_compra : "—")}</td><td><Badge v={c.estado} /></td><td className="fz-r">{fmt(c.diferencia)}</td><td>{c.usuario?.nombre || "—"}</td><td>{c.observacion_problema || "—"}</td></tr>)}</tbody></table></div></div></div>);
}
