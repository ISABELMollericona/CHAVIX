"use client";
import JTabla from "@/components/comunes/JTabla";
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useState } from "react";
import { Badge, api, fecha, fmt } from "../../ui";

export default function Historial() {
  const [rows, setRows] = useState<any[]>([]);
  useEffect(() => { api("/api/conciliacion-bancaria/historial").then((d) => setRows(d.data || [])); }, []);
  return (
    <div className="fz-page"><div className="fz-head"><h2><i className="fas fa-history" /> Historial de Conciliaciones</h2></div>
      <div className="fz-card"><div style={{ overflowX: "auto" }}><JTabla clave="finanzas_conciliacion_historial" cols={[{ titulo: "#", w: 50 }, { titulo: "Fecha Conciliación", w: 150 }, { titulo: "Movimiento Bancario" }, { titulo: "Monto", w: 100, align: "right" }, { titulo: "Documento", w: 120 }, { titulo: "Estado", w: 110 }, { titulo: "Diferencia", w: 100, align: "right" }, { titulo: "Usuario" }, { titulo: "Observación" }]}
          rows={rows.map((c) => [c.id, fecha(c.fecha_conciliacion), c.movimiento_bancario?.descripcion || "—", fmt(c.movimiento_bancario?.monto), c.factura?.numero_factura || (c.id_compra ? "Comp#" + c.id_compra : "—"), <Badge key="e" v={c.estado} />, fmt(c.diferencia), c.usuario?.nombre || "—", c.observacion_problema || "—"])} /></div></div></div>);
}
