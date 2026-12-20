"use client";
import React from "react";
import { api, btn, box, money, Tabla, RespCompras } from "../ui";

type Fila = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const hoy = () => new Date().toISOString().slice(0, 10);

export default function Informes() {
  const [tab, setTab] = React.useState<"informe" | "cuentas">("informe");
  const [ini, setIni] = React.useState(hoy()); const [fin, setFin] = React.useState(hoy()); const [env, setEnv] = React.useState("Todos");
  const [col, setCol] = React.useState("nit"); const [q, setQ] = React.useState("");
  const [filas, setFilas] = React.useState<Fila[]>([]); const [tot, setTot] = React.useState<Fila>({});
  const buscar = React.useCallback(async () => {
    const r = await api(`/api/compras/${tab}?fecha_inicio=${ini}&fecha_fin=${fin}&estado_envio=${env}`);
    setFilas(r.data.compras ?? []); setTot(r.data.totales ?? {});
  }, [tab, ini, fin, env]);
  React.useEffect(() => { buscar(); }, [buscar]);
  const vis = filas.filter((c) => {
    const v = col === "nit" ? c.nit_proveedor : col === "razon" ? c.razon_social : col === "factura" ? c.nro_factura : c.estado;
    return String(v ?? "").toLowerCase().includes(q.toLowerCase());
  });
  const cols = tab === "informe"
    ? ["Fecha Factura", "Estado", "Nro. Factura", "NIT", "Nombre / Razón Social", "Importe Total", "Descuentos", "Total Pagar", "Total Pagado", "Total Saldo", "Responsable"]
    : ["Fecha Factura", "Nro Factura", "NIT", "Nombre / Razón Social", "Total Pagar", "Total Pagado", "Total Saldo", "Forma Pago", "Días", "Fecha Vencimiento", "Días Mora", "Obs. Mora", "Responsable"];
  const rows = vis.map((c) => tab === "informe"
    ? [c.fecha_factura, c.estado, c.nro_factura, c.nit_proveedor, c.razon_social, money(c.importe_total), money(c.descuento), money(c.total_pagar), money(c.total_pagado), money(c.total_saldo), c.responsable_compra]
    : [c.fecha_factura, c.nro_factura, c.nit_proveedor, c.razon_social, money(c.total_pagar), money(c.total_pagado), money(c.total_saldo), c.forma_pago, c.dias, c.fecha_vencimiento, c.dias_mora, c.observacion_mora, c.responsable_compra]);
  const exportar = () => {
    const csv = [cols, ...rows].map((r) => r.map((x) => `"${String(x ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv" })); a.download = `compras_${tab}.csv`; a.click();
  };
  return (
    <div className="cz-wrap" style={{ display: "flex", flexDirection: "column", height: "100%", fontFamily: "'Segoe UI', Arial, sans-serif" }}>
      <RespCompras />
      <div className="cz-tabs" style={{ display: "flex", background: "#f5f5f5", borderBottom: "2px solid #ddd" }}>
        {(["informe", "cuentas"] as const).map((t) => <button key={t} onClick={() => setTab(t)} style={{ padding: "10px 18px", border: "none", cursor: "pointer", fontWeight: 600, background: tab === t ? "#fff" : "var(--primary, #1a7f8e)", color: tab === t ? "var(--primary, #1a7f8e)" : "#fff" }}>{t === "informe" ? "Informe de compras" : "Cuentas por pagar"}</button>)}
      </div>
      <div className="cz-bar" style={{ padding: "8px 12px", display: "flex", gap: 12, alignItems: "flex-end", flexWrap: "wrap" }}>
        <label style={{ fontSize: "0.8rem" }}>Fecha inicial:<br /><input type="date" style={box} value={ini} onChange={(e) => setIni(e.target.value)} /></label>
        <label style={{ fontSize: "0.8rem" }}>Fecha final:<br /><input type="date" style={box} value={fin} onChange={(e) => setFin(e.target.value)} /></label>
        <label style={{ fontSize: "0.8rem" }}>Estado de envío<br /><select style={box} value={env} onChange={(e) => setEnv(e.target.value)}><option>Todos</option><option>Pendiente</option><option>Enviado</option></select></label>
        <select style={box} value={col} onChange={(e) => setCol(e.target.value)}><option value="nit">NIT</option><option value="razon">Nombre/Razón Social</option><option value="factura">Nro Factura</option><option value="estado">Estado Factura</option></select>
        <input style={{ ...box, flex: 1 }} placeholder="Buscar" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <Tabla cols={cols} rows={rows} />
      <div className="cz-sum" style={{ borderTop: "2px solid #333", padding: "6px 12px", display: "flex", justifyContent: "space-between", fontSize: "0.85rem" }}>
        <span>Total compras: <b>{tot.total_compras ?? 0}</b></span>
        <span className="cz-sum" style={{ display: "flex", gap: 15 }}>
          {tab === "informe" && <><span>Importe: <b>{money(tot.importe)}</b></span><span style={{ color: "#dc3545" }}>Descuento: <b>{money(tot.descuento)}</b></span></>}
          <span>Total: <b>{money(tot.total)}</b></span><span>A Cuenta: <b>{money(tot.a_cuenta)}</b></span><span>Saldo: <b>{money(tot.saldo)}</b></span>
        </span>
      </div>
      <div className="cz-bar" style={{ padding: "8px 12px", display: "flex", gap: 10 }}>
        <button style={btn("#6c757d")} onClick={exportar}>Exportar CSV</button><button style={btn("#17a2b8")} onClick={() => window.print()}>Imprimir</button>
      </div>
    </div>
  );
}
