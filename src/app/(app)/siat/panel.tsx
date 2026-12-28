"use client";
import React from "react";
import { api, Tabla, money, RespCompras } from "../compras/ui";
import { Cabecera, Card, Estado, EstilosSiat, Icono, Stats } from "./estilos";
import Modal, { campoM, Codigo, Etiqueta } from "./Modal";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Tab = "estado" | "pendientes" | "eventos" | "paquetes" | "notas";
const TABS: [Tab, string, string][] = [["pendientes", "Facturas pendientes", "clock-rotate-left"], ["paquetes", "Historial paquetes", "inbox"], ["eventos", "Eventos SIAT", "calendar-days"], ["estado", "Estado del sistema", "arrow-trend-up"], ["notas", "Notas C/D", "file-invoice"]];
type Ventana = "" | "cuis" | "cufd" | "paquete" | "evento";

export default function PanelSiat() {
  const [tab, setTab] = React.useState<Tab>("pendientes");
  const [msg, setMsg] = React.useState("");
  const [d, setD] = React.useState<any>({});
  const [rows, setRows] = React.useState<any[]>([]);
  const [ev, setEv] = React.useState({ codigo_evento: "1", descripcion: "", inicio: "", fin: "", pv: "0" });
  const [modal, setModal] = React.useState<Ventana>("");
  const [gen, setGen] = React.useState({ id_evento: 0, sector: "1", pv: "0" });
  const [eventos, setEventos] = React.useState<any[]>([]);
  const [res, setRes] = React.useState(""); const [busy, setBusy] = React.useState(false);
  const [xml, setXml] = React.useState<{ id: number; filas: any[] } | null>(null);
  const abrir = (m: Ventana) => { setRes(""); setModal(m); };
  const cerrar = React.useCallback(() => setModal(""), []);
  const cerrarXml = React.useCallback(() => setXml(null), []);

  const [resumen, setResumen] = React.useState<any>({});
  const [cufd, setCufd] = React.useState<any>(undefined); // undefined = todavía consultando
  const pedido = React.useRef(0);
  const cargar = React.useCallback(async () => {
    const n = ++pedido.current; // una respuesta de otra pestaña que llegue tarde se descarta
    setRows([]);
    void api("/api/siat/contingencias/resumen").then((r) => setResumen(r.data ?? {}));
    // Si la petición falla (500 / red) se conserva lo último que se mostró: un error no significa "sin CUFD".
    void api("/api/siat/panel").then((r) => { if (r.ok && r.data?.success) setCufd(r.data.cufd ?? null); }).catch(() => {});
    if (tab === "estado") {
      // Cada tarjeta se llena cuando llega su respuesta: la conexión consulta al SIN y puede tardar
      void api("/api/siat/connection-status").then((r) => setD((x: any) => ({ ...x, con: r.ok ? r.data : { error: r.data?.error ?? `Error ${r.status}` } })));
      void api("/api/siat-config/estado").then((r) => setD((x: any) => ({ ...x, cfg: r.ok ? r.data : { error: r.status === 403 ? "Solo un administrador puede ver las credenciales." : r.data?.error ?? `Error ${r.status}` } })));
    } else {
      const url = { pendientes: "/api/siat/contingencias/pendientes", eventos: "/api/siat/contingencias/eventos", paquetes: "/api/siat/contingencias/paquetes", notas: "/api/notas-credito-debito/listar" }[tab];
      const r = await api(url);
      if (n !== pedido.current) return;
      setRows(r.data?.data ?? []);
      if (!r.ok) setMsg(r.data?.error ?? r.data?.message ?? `Error ${r.status} al cargar la lista`);
    }
  }, [tab]);
  React.useEffect(() => { void cargar(); }, [cargar]);

  const enCurso = React.useRef(false);
  const accion = async (url: string, method = "POST", body?: unknown) => {
    if (enCurso.current) return; // evita enviar dos veces al SIN con doble clic
    enCurso.current = true; setMsg("Procesando…");
    try {
      const r = await api(url, method, body);
      setMsg(r.data?.mensaje ?? r.data?.message ?? r.data?.error ?? (r.ok && r.data?.success !== false ? "Operación realizada" : "Error"));
      await cargar();
    } finally { enCurso.current = false; }
  };
  /** Acción de una ventana: la respuesta queda dentro de ella. */
  const enModal = async (url: string, body?: unknown) => {
    setBusy(true); setRes("Procesando…");
    const r = await api(url, "POST", body ?? {});
    const ok = r.ok && r.data?.success !== false;
    setRes(r.data?.mensaje ?? r.data?.message ?? r.data?.error ?? (ok ? "Operación realizada" : `Error ${r.status}`));
    // Evento registrado: se limpian las fechas para no registrarlo dos veces
    if (ok && url.endsWith("registrar-evento")) setEv((x) => ({ ...x, inicio: "", fin: "", descripcion: "" }));
    setBusy(false); await cargar(); return ok;
  };
  // Como en Laravel: al renovar el CUIS también se pide un CUFD nuevo.
  const renovarCuis = async (pv: number) => { if (await enModal(`/api/siat/renovar-cuis/${pv}`)) await enModal(`/api/siat/cufd?pv=${pv}`); };
  const verXml = async (id: number) => { const r = await api(`/api/siat/contingencias/paquete/${id}`); setXml({ id, filas: r.data?.data ?? [] }); };
  const abrirPaquete = (evento?: any) => {
    setGen({ id_evento: evento?.id ?? 0, sector: "1", pv: String(evento?.codigoPuntoVenta ?? 0) }); abrir("paquete");
    if (evento) setEventos([evento]); else void api("/api/siat/contingencias/eventos").then((r) => setEventos(r.data?.data ?? []));
  };

  return (
    <div className="st-wrap cz-wrap">
      <RespCompras />
      <EstilosSiat />
      <Cabecera icono="paper-plane" titulo="Contingencias SIAT — Envío por paquete" sub={cufd ? `${cufd.vigente === false ? "CUFD vencido" : "CUFD activo"} (vence ${cufd.fecha_vigencia}): ${String(cufd.codigo).slice(0, 32)}…` : cufd === undefined ? "Consultando CUFD…" : "Sin CUFD activo"}>
        <button type="button" className="st-btn" title="Solicitar un nuevo CUIS a SIAT ahora (también renueva CUFD)" onClick={() => abrir("cuis")}><Icono i="key" />Renovar CUIS</button>
        <button type="button" className="st-btn" title="Solicitar un nuevo CUFD a SIAT ahora" onClick={() => abrir("cufd")}><Icono i="rotate" />Renovar CUFD</button>
        <button type="button" className="st-btn" title="Agrupa facturas pendientes en un paquete según sector y punto de venta" onClick={() => abrirPaquete()}><Icono i="box-archive" />Generar paquete</button>
      </Cabecera>
      <Stats lista={[["Pendientes de envío", resumen.pendientes ?? "—"], ["En paquete", resumen.en_paquete ?? "—"], ["Enviadas a SIAT", resumen.enviadas ?? "—"]]} />
      <div className="st-barra cz-tabs">
        {TABS.map(([k, l, i]) => <button type="button" key={k} className={`st-tab${tab === k ? " on" : ""}`} onClick={() => setTab(k)}><Icono i={i} />{l}</button>)}
        <button type="button" className="st-btn claro chico" style={{ marginLeft: "auto" }} onClick={() => void cargar()}><Icono i="rotate-right" />Refrescar</button>
      </div>
      {msg && <div className="st-msg">{msg}</div>}

      {tab === "estado" && (
        <>
          <div className="st-grid">
            <Card t="Conexión" icono="signal">{!d.con ? <span className="st-badge">Verificando…</span> : <>{d.con.conectado ? <span className="st-badge ok">Conectado</span> : <span className="st-badge mal">Sin conexión</span>}{d.con.error ? <div style={{ fontSize: 12 }}>{d.con.error}</div> : null}<div style={{ marginTop: 6 }}>Ambiente: {d.con.ambiente === 1 ? "Producción" : d.con.ambiente === 2 ? "Pruebas" : "no definido"}</div></>}</Card>
            <Card t="Credenciales" icono="id-card">{!d.cfg ? <span className="st-badge">Verificando…</span> : d.cfg.error ? <div style={{ fontSize: 12 }}>{d.cfg.error}</div> : ([["Token", d.cfg.token], ["NIT", d.cfg.nit], ["Sistema", d.cfg.codigo_sistema]] as [string, boolean][]).map(([k, v]) => <span key={k} className={`st-badge ${v ? "ok" : "mal"}`} style={{ marginRight: 6 }}>{v ? "✓" : "✗"} {k}</span>)}</Card>
            <Card t="Contingencia" icono="triangle-exclamation">Pendientes: {resumen.pendientes ?? 0} · Paquetes: {resumen.paquetes ?? 0} · Eventos activos: {resumen.eventos_activos ?? 0}</Card>
          </div>
          <div className="st-barra">
            <button type="button" className="st-btn" onClick={() => accion("/api/siat/sincronizar", "POST", {})}><Icono i="arrows-rotate" />Sincronizar catálogos</button>
            <a className="st-enlace" href="/modulo/siat_inspector">Qué se envía al SIAT / ver histórico de envíos →</a>
          </div>
        </>
      )}

      {tab === "pendientes" && <Tabla informe={{ titulo: "SIAT - facturas pendientes" }} cols={["ID", "ID factura", "CUF", "Sector", "Estado"]} rows={rows.map((r) => [r.id, r.idFactura ?? r.id_factura, String(r.cuf ?? "").slice(0, 16) + "…", r.codigoDocumentoSector ?? "", <Estado key="e" v={r.estadoGeneral} />])} />}

      {tab === "eventos" && (
        <>
          <div><button type="button" className="st-btn" onClick={() => abrir("evento")}><Icono i="plus" />Registrar evento</button></div>
          <Tabla informe={{ titulo: "SIAT - eventos de contingencia" }} cols={["ID", "Código", "Descripción", "Inicio", "Fin", "PV", "Estado", ""]} rows={rows.map((r) => [r.id, r.codigoEvento, r.descripcion, fechaBo(r.fechaInicioEvento), fechaBo(r.fechaFinEvento), r.codigoPuntoVenta ?? "—", <Estado key="e" v={r.estadoEvento} />,
            r.codigoRecepcion ? <button type="button" key="g" className="st-btn chico" onClick={() => abrirPaquete(r)}>Generar paquete</button> : ""])} />
        </>
      )}

      {tab === "paquetes" && <Tabla informe={{ titulo: "SIAT - paquetes" }} cols={["ID", "Evento", "Facturas", "Estado", "Recepción", ""]} rows={rows.map((r) => [r.id, r.idEvento ?? (r.notas === "masiva" ? "Masiva" : "—"), r.cantidadFacturas, <Estado key="e" v={r.estadoPaquete} />, r.codigoRecepcion ?? "",
        <span key="a" style={{ display: "inline-flex", gap: 4 }}>{r.estadoPaquete !== "validado" && <button type="button" className="st-btn chico" onClick={async () => await confirm(`¿Enviar el paquete #${r.id} al SIAT ahora?`) && accion(`/api/siat/contingencias/enviar-paquete/${r.id}`)}>Enviar</button>}
          <button type="button" className="st-btn chico ambar" onClick={async () => await confirm(`¿Validar la recepción del paquete #${r.id} en SIAT?`) && accion(`/api/siat/contingencias/enviar-paquete/${r.id}`, "PUT")}>Validar</button>
          <button type="button" className="st-btn chico claro" title="Ver XML de facturas" onClick={() => verXml(Number(r.id))}>XML</button>
          {r.estadoPaquete !== "validado" && <button type="button" className="st-btn chico rojo" onClick={async () => await confirm(`¿Inactivar el paquete #${r.id}?\nSolo se inactivan paquetes no validados por SIAT; sus facturas vuelven a quedar pendientes.`) && accion(`/api/siat/contingencias/paquete/${r.id}`, "PATCH")}>Inactivar</button>}</span>])} />}

      {tab === "notas" && <Tabla informe={{ titulo: "SIAT - notas de crédito y débito" }} cols={["Nro", "Tipo", "Fecha", "Factura", "Cliente", "Total", "SIAT", ""]} rows={rows.map((r) => [r.nro_nota, r.tipo, r.fecha_nota, r.factura_no, r.nombre_razon_social, money(r.total_devolucion), <Estado key="e" v={r.estado_siat} />,
        <span key="a" style={{ display: "inline-flex", gap: 4 }}>{!["VALIDADA", "ANULADA", "REVERTIDA"].includes(estadoNota(r)) && <button type="button" className="st-btn chico ambar" onClick={async () => await confirm(`¿Enviar la nota #${r.nro_nota} al SIAT?`) && accion(`/api/notas-credito-debito/${r.id}/reintentar-siat`)}>Reintentar</button>}
          {r.cuf && !["ANULADA", "RECHAZADA"].includes(estadoNota(r)) && <button type="button" className="st-btn chico rojo" onClick={async () => await confirm("¿Anular la nota en SIAT?") && accion(`/api/notas-credito-debito/${r.id}/anular`, "POST", { codigo_motivo: 1 })}>Anular</button>}</span>])} />}

      {(modal === "cuis" || modal === "cufd") && (
        <Modal titulo={modal === "cuis" ? "Renovar CUIS" : "Renovar CUFD"} onClose={cerrar}>
          <p>¿Para qué punto de venta deseas renovar el {modal.toUpperCase()}?</p>
          <div style={{ display: "flex", gap: 10, justifyContent: "center" }}>
            {[0, 1].map((pv) => <button key={pv} className="st-btn" disabled={busy} onClick={() => (modal === "cuis" ? renovarCuis(pv) : enModal(`/api/siat/cufd?pv=${pv}`))}>PV {pv}</button>)}
          </div>
          {res && <p style={{ marginTop: 12 }}>{res}</p>}
        </Modal>)}
      {modal === "paquete" && (
        <Modal titulo="Generar paquete" onClose={cerrar}>
          <Etiqueta t="EVENTO *">
            <select style={campoM} value={gen.id_evento} onChange={(e) => setGen({ ...gen, id_evento: Number(e.target.value) })}>
              <option value={0}>Seleccione un evento registrado…</option>
              {eventos.filter((e) => e.codigoRecepcion).map((e) => <option key={e.id} value={e.id}>#{e.id} · {e.descripcion}</option>)}
            </select></Etiqueta>
          <Etiqueta t="SECTOR DOCUMENTO"><select style={campoM} value={gen.sector} onChange={(e) => setGen({ ...gen, sector: e.target.value })}><option value="1">1 · Factura compra-venta</option><option value="35">35 · Compra-venta bonificaciones</option></select></Etiqueta>
          <Etiqueta t="PUNTO DE VENTA"><input style={campoM} type="number" min={0} value={gen.pv} onChange={(e) => setGen({ ...gen, pv: e.target.value })} /></Etiqueta>
          <button className="st-btn" disabled={busy || !eventos.some((e) => e.id === gen.id_evento && e.codigoRecepcion)}onClick={() => enModal("/api/siat/contingencias/generar-paquete", { id_evento: gen.id_evento, sector: Number(gen.sector), pv: Number(gen.pv) })}>Generar paquete</button>
          {res && <p style={{ marginTop: 12 }}>{res}</p>}
        </Modal>)}
      {modal === "evento" && (
        <Modal titulo="Registrar evento significativo" onClose={cerrar}>
          <Etiqueta t="TIPO DE EVENTO *">
            <select style={campoM} value={ev.codigo_evento} onChange={(e) => setEv({ ...ev, codigo_evento: e.target.value })}>
              <option value="1">1 · Corte de internet</option><option value="2">2 · Inaccesibilidad SIAT</option><option value="3">3 · Ingreso a zonas sin internet</option>
              <option value="4">4 · Venta en lugares sin internet</option><option value="5">5 · Virus / falla informática</option><option value="6">6 · Cambio de infraestructura</option><option value="7">7 · Corte de energía</option>
            </select></Etiqueta>
          <Etiqueta t="INICIO *"><input style={campoM} type="datetime-local" value={ev.inicio} onChange={(e) => setEv({ ...ev, inicio: e.target.value })} /></Etiqueta>
          <Etiqueta t="FIN (vacío = ahora)"><input style={campoM} type="datetime-local" value={ev.fin} onChange={(e) => setEv({ ...ev, fin: e.target.value })} /></Etiqueta>
          <Etiqueta t="PUNTO DE VENTA"><input style={campoM} type="number" min={0} value={ev.pv} onChange={(e) => setEv({ ...ev, pv: e.target.value })} /></Etiqueta>
          <Etiqueta t="DESCRIPCIÓN"><input style={campoM} maxLength={255} placeholder="Vacío = descripción del tipo" value={ev.descripcion} onChange={(e) => setEv({ ...ev, descripcion: e.target.value })} /></Etiqueta>
          <button className="st-btn" disabled={busy || !ev.inicio} onClick={() => enModal("/api/siat/contingencias/registrar-evento", { codigo_evento: Number(ev.codigo_evento), descripcion: ev.descripcion, pv: Number(ev.pv), inicio: new Date(ev.inicio).toISOString(), ...(ev.fin ? { fin: new Date(ev.fin).toISOString() } : {}) })}>Registrar evento</button>
          {res && <p style={{ marginTop: 12 }}>{res}</p>}
        </Modal>)}
      {xml && (
        <Modal titulo={`XML de las facturas del paquete #${xml.id}`} ancho={820} onClose={cerrarXml}>
          {xml.filas.length ? xml.filas.map((f) => <details key={f.id} style={{ marginBottom: 6 }}><summary style={{ cursor: "pointer" }}>Factura #{f.idFactura} · {String(f.cuf ?? "").slice(0, 24)}…</summary><Codigo texto={f.xmlGenerado ?? ""} /></details>) : <p>El paquete no tiene facturas.</p>}
        </Modal>)}
    </div>
  );
}

const estadoNota = (r: any) => String(r.estado_siat ?? "").toUpperCase();

function fechaBo(v: unknown): string {
  if (!v) return "—";
  const d = new Date(String(v));
  return isNaN(d.getTime()) ? String(v) : d.toLocaleString("es-BO", { timeZone: "America/La_Paz", hour12: false });
}
