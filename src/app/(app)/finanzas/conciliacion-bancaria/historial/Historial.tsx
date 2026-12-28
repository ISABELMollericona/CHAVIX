"use client";
import JTabla from "@/components/comunes/JTabla";
/* eslint-disable @typescript-eslint/no-explicit-any */
import Link from "next/link";
import { useEffect, useState } from "react";
import { Badge, api, fecha, fmt } from "../../ui";

export default function Historial() {
  const [rows, setRows] = useState<any[]>([]); const [page, setPage] = useState(1); const [ultima, setUltima] = useState(1);
  useEffect(() => { api("/api/conciliacion-bancaria/historial?page=" + page).then((d) => { setRows(d.data || []); setUltima(d.last_page || 1); }); }, [page]);
  return (
    <div className="fz-page"><div className="fz-head"><div><h2><i className="fas fa-history" /> Historial de Conciliaciones</h2><p>Registro de movimientos bancarios conciliados</p></div>
      <Link className="fz-btn sec" style={{ textDecoration: "none" }} href="/finanzas/conciliacion-bancaria"><i className="fas fa-arrow-left" /> Volver</Link></div>
      <div className="fz-card"><div style={{ overflowX: "auto" }}><JTabla informe={{ titulo: "Historial de conciliaciones", todas: async () => {
        const filas: React.ReactNode[][] = [];
        for (let p = 1, u = 1; p <= u; p++) {
          const d = await api("/api/conciliacion-bancaria/historial?page=" + p); u = d.last_page || 1;
          for (const c of d.data || []) { const m = c.movimiento_bancario; filas.push([c.id, c.fecha_conciliacion ? fecha(c.fecha_conciliacion) : "", m ? `${m.numero_transaccion} ${m.descripcion ?? ""}` : "", m ? "Bs " + fmt(m.monto) : "",
            c.id_factura ? "Factura #" + c.id_factura : c.id_compra ? "Compra #" + c.id_compra : "Sin documento", c.estado || "PENDIENTE", Number(c.diferencia) ? "Bs " + fmt(c.diferencia) : "", c.usuario?.nombre || "", c.observacion_problema || ""]); }
        }
        return filas;
      } }} clave="finanzas_conciliacion_historial" vacio="No hay conciliaciones registradas" cols={[{ titulo: "#", w: 50 }, { titulo: "Fecha Conciliación", w: 150 }, { titulo: "Movimiento Bancario" }, { titulo: "Monto", w: 100, align: "right" }, { titulo: "Documento", w: 120 }, { titulo: "Estado", w: 110 }, { titulo: "Diferencia", w: 100, align: "right" }, { titulo: "Usuario" }, { titulo: "Observación" }]}
          rows={rows.map((c) => { const m = c.movimiento_bancario; return [c.id, c.fecha_conciliacion ? fecha(c.fecha_conciliacion) : "—",
            m ? <span key="m"><b>{m.numero_transaccion}</b><br /><small>{m.descripcion}</small></span> : "—", m ? "Bs " + fmt(m.monto) : "—",
            c.id_factura ? "Factura #" + c.id_factura : c.id_compra ? "Compra #" + c.id_compra : "Sin documento", <Badge key="e" v={c.estado || "PENDIENTE"} />,
            Number(c.diferencia) ? <span key="d" className="neg">Bs {fmt(c.diferencia)}</span> : "—", c.usuario?.nombre || "—", c.observacion_problema || "—"]; })} /></div>
        {ultima > 1 && <div style={{ display: "flex", gap: 10, justifyContent: "center", alignItems: "center", padding: 10 }}>
          <button className="fz-btn sm sec" disabled={page <= 1} onClick={() => setPage(page - 1)}>Anterior</button><span>Página {page} de {ultima}</span>
          <button className="fz-btn sm sec" disabled={page >= ultima} onClick={() => setPage(page + 1)}>Siguiente</button></div>}</div></div>);
}
