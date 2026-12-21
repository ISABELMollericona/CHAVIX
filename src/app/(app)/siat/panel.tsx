"use client";
import React from "react";
import { P, api, btn, box, Tabla, money, RespCompras } from "../compras/ui";

type Tab = "estado" | "pendientes" | "eventos" | "paquetes" | "notas";
const TABS: [Tab, string][] = [["estado", "Estado SIAT"], ["pendientes", "Contingencia"], ["eventos", "Eventos"], ["paquetes", "Paquetes"], ["notas", "Notas C/D"]];

export default function PanelSiat() {
  const [tab, setTab] = React.useState<Tab>("estado");
  const [msg, setMsg] = React.useState("");
  const [d, setD] = React.useState<any>({}); // eslint-disable-line @typescript-eslint/no-explicit-any
  const [rows, setRows] = React.useState<any[]>([]); // eslint-disable-line @typescript-eslint/no-explicit-any
  const [ev, setEv] = React.useState({ codigo_evento: "1", descripcion: "", inicio: "" });

  const cargar = React.useCallback(async () => {
    setRows([]);
    if (tab === "estado") {
      const [c, e, r] = await Promise.all([api("/api/siat/connection-status"), api("/api/siat-config/estado"), api("/api/siat/contingencias/resumen")]);
      setD({ con: c.data, cfg: e.data, res: r.data });
    } else {
      const url = { pendientes: "/api/siat/contingencias/pendientes", eventos: "/api/siat/contingencias/eventos", paquetes: "/api/siat/contingencias/paquetes", notas: "/api/notas-credito-debito/listar" }[tab];
      const r = await api(url); setRows(r.data?.data ?? []);
    }
  }, [tab]);
  React.useEffect(() => { void cargar(); }, [cargar]);

  const accion = async (url: string, method = "POST", body?: unknown) => {
    const r = await api(url, method, body);
    setMsg(r.data?.message ?? r.data?.error ?? (r.ok ? "Operación realizada" : "Error")); await cargar();
  };

  return (
    <div className="cz-wrap" style={{ padding: 16, display: "flex", flexDirection: "column", height: "100%", gap: 10 }}>
      <RespCompras />
      <h2 style={{ color: P, margin: 0 }}>SIAT — Facturación electrónica</h2>
      <div className="cz-tabs" style={{ display: "flex", gap: 6 }}>
        {TABS.map(([k, l]) => <button key={k} onClick={() => setTab(k)} style={{ ...btn(tab === k ? P : "#888"), padding: "6px 14px" }}>{l}</button>)}
      </div>
      {msg && <div style={{ background: "#eef6ff", padding: 8, borderRadius: 4 }}>{msg}</div>}

      {tab === "estado" && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))", gap: 10 }}>
          <Card t="Conexión">{d.con?.conectado ? "✅ Conectado" : "❌ Sin conexión"}{d.con?.error ? <div style={{ fontSize: 12 }}>{d.con.error}</div> : null}<div>Ambiente: {d.con?.ambiente ?? "no definido"}</div></Card>
          <Card t="Credenciales (env)">Token: {d.cfg?.token ? "✔" : "✘"} · NIT: {d.cfg?.nit ? "✔" : "✘"} · Sistema: {d.cfg?.codigo_sistema ? "✔" : "✘"}</Card>
          <Card t="Contingencia">Pendientes: {d.res?.pendientes ?? 0} · Paquetes: {d.res?.paquetes ?? 0} · Eventos activos: {d.res?.eventos_activos ?? 0}</Card>
          <div><button style={btn(P)} onClick={() => accion("/api/siat/sincronizar", "POST", {})}>Sincronizar catálogos</button></div>
        </div>
      )}

      {tab === "pendientes" && <Tabla cols={["ID", "Factura", "CUF", "Sector", "Estado"]} rows={rows.map((r) => [r.id, r.idFactura ?? r.id_factura, String(r.cuf ?? "").slice(0, 16) + "…", r.codigoDocumentoSector ?? "", r.estadoGeneral ?? ""])} />}

      {tab === "eventos" && (
        <>
          <div className="cz-bar" style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <select style={box} value={ev.codigo_evento} onChange={(e) => setEv({ ...ev, codigo_evento: e.target.value })}>
              <option value="1">1 · Corte de internet</option><option value="2">2 · Inaccesibilidad SIAT</option><option value="3">3 · Ingreso a zonas sin internet</option>
              <option value="4">4 · Venta en lugares sin internet</option><option value="5">5 · Virus / falla informática</option><option value="6">6 · Cambio de infraestructura</option><option value="7">7 · Corte de energía</option>
            </select>
            <input style={box} type="datetime-local" value={ev.inicio} onChange={(e) => setEv({ ...ev, inicio: e.target.value })} />
            <input style={{ ...box, width: 260 }} placeholder="Descripción" value={ev.descripcion} onChange={(e) => setEv({ ...ev, descripcion: e.target.value })} />
            <button style={btn(P)} disabled={!ev.inicio} onClick={() => accion("/api/siat/contingencias/registrar-evento", "POST", { ...ev, codigo_evento: Number(ev.codigo_evento), inicio: new Date(ev.inicio).toISOString() })}>Registrar evento</button>
          </div>
          <Tabla cols={["ID", "Código", "Descripción", "Inicio", "Fin", "Estado", ""]} rows={rows.map((r) => [r.id, r.codigoEvento, r.descripcion, fechaBo(r.fechaInicioEvento), fechaBo(r.fechaFinEvento), r.estadoEvento,
            <button key="g" style={{ ...btn(P), padding: "3px 10px" }} onClick={() => accion("/api/siat/contingencias/generar-paquete", "POST", { id_evento: r.id })}>Generar paquete</button>])} />
        </>
      )}

      {tab === "paquetes" && <Tabla cols={["ID", "Evento", "Facturas", "Estado", "Recepción", ""]} rows={rows.map((r) => [r.id, r.eventoId ?? r.idEvento, r.cantidadFacturas, r.estadoPaquete, r.codigoRecepcion ?? "",
        <span key="a"><button style={{ ...btn(P), padding: "3px 10px" }} onClick={() => accion(`/api/siat/contingencias/enviar-paquete/${r.id}`)}>Enviar</button>{" "}
          <button style={{ ...btn("#e67e22"), padding: "3px 10px" }} onClick={() => accion(`/api/siat/contingencias/enviar-paquete/${r.id}`, "PUT")}>Validar</button>{" "}
          <button style={{ ...btn("#c0392b"), padding: "3px 10px" }} onClick={() => confirm("¿Eliminar el paquete?") && accion(`/api/siat/contingencias/paquete/${r.id}`, "DELETE")}>Eliminar</button></span>])} />}

      {tab === "notas" && <Tabla cols={["Nro", "Tipo", "Fecha", "Factura", "Cliente", "Total", "SIAT", ""]} rows={rows.map((r) => [r.nro_nota, r.tipo, r.fecha_nota, r.factura_no, r.nombre_razon_social, money(r.total_devolucion), r.estado_siat ?? "—",
        <span key="a"><button style={{ ...btn("#e67e22"), padding: "3px 10px" }} onClick={() => accion(`/api/notas-credito-debito/${r.id}/reintentar-siat`)}>Reintentar</button>{" "}
          <button style={{ ...btn("#c0392b"), padding: "3px 10px" }} onClick={() => confirm("¿Anular la nota en SIAT?") && accion(`/api/notas-credito-debito/${r.id}/anular`, "POST", { codigo_motivo: 1 })}>Anular</button></span>])} />}
    </div>
  );
}

function Card({ t, children }: { t: string; children: React.ReactNode }) {
  return <div style={{ border: "1px solid #ddd", borderRadius: 6, padding: 12 }}><div style={{ fontWeight: 700, color: P, marginBottom: 6 }}>{t}</div>{children}</div>;
}

function fechaBo(v: unknown): string {
  if (!v) return "—";
  const d = new Date(String(v));
  return isNaN(d.getTime()) ? String(v) : d.toLocaleString("es-BO", { timeZone: "America/La_Paz", hour12: false });
}
