"use client";
import React from "react";
import { api, Tabla } from "../compras/ui";
import { Cabecera, Card, Estado, EstilosSiat, Icono, Stats } from "./estilos";
import Modal, { campoM, Codigo, Etiqueta, Pestanas } from "./Modal";

/* eslint-disable @typescript-eslint/no-explicit-any */
const fecha = (v: unknown) => { if (!v) return "—"; const s = String(v); const d = new Date(/^\d{4}-\d\d-\d\d[ T][\d:.]+$/.test(s) ? s.replace(" ", "T") + "Z" : s); return isNaN(d.getTime()) ? String(v) : d.toLocaleString("es-BO", { timeZone: "America/La_Paz", hour12: false }); };
const json = (v: unknown) => (v ? (typeof v === "string" ? v : JSON.stringify(v, null, 2)) : "");
function Marco({ icono, titulo, sub, acciones, children }: { icono: string; titulo: string; sub?: string; acciones?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="st-wrap cz-wrap">
      <EstilosSiat />
      <Cabecera icono={icono} titulo={titulo} sub={sub}>{acciones}</Cabecera>
      {children}
    </div>
  );
}
const Msg = ({ m, err }: { m: string; err?: boolean }) => (m ? <div className={`st-msg${err ? " err" : ""}`}>{m}</div> : null);

/** Mensaje claro si la API devuelve error (p. ej. SIAT sin conexión/credenciales). */
const err = (r: { ok: boolean; status: number; data: any }) => r.data?.message ?? r.data?.error ?? (r.ok ? "" : `Error ${r.status}`);

export function Homologacion() {
  const [rows, setRows] = React.useState<any[]>([]);
  const [filtro, setFiltro] = React.useState("todos");
  const [q, setQ] = React.useState("");
  const [cat, setCat] = React.useState<any[]>([]);
  const [edit, setEdit] = React.useState<Record<number, string>>({});
  const [msg, setMsg] = React.useState(""); const [cargando, setCargando] = React.useState(true);
  const [sinc, setSinc] = React.useState(false);
  const cargar = React.useCallback(async () => {
    const r = await api("/api/siat/productos-servicios/homologacion");
    setRows(r.data?.data ?? []); setMsg(err(r)); setCargando(false);
  }, []);
  // El API devuelve como máximo 200 códigos: al escribir se vuelve a buscar en todo el catálogo.
  const [busca, setBusca] = React.useState("");
  const catalogo = React.useCallback(() => api(`/api/siat/productos-servicios?buscar=${encodeURIComponent(busca)}`).then((r) => setCat(r.data?.data ?? [])), [busca]);
  React.useEffect(() => { void cargar(); }, [cargar]);
  React.useEffect(() => { const t = setTimeout(() => void catalogo(), 300); return () => clearTimeout(t); }, [catalogo]);
  const con = rows.filter((r) => r.codigo_producto_sin).length;
  const vis = rows.filter((r) => (filtro === "con" ? r.codigo_producto_sin : filtro === "sin" ? !r.codigo_producto_sin : true) &&
    (!q || `${r.nombre_generico ?? ""} ${r.nombre_comercial ?? ""} ${r.codigo ?? ""}`.toLowerCase().includes(q.toLowerCase())));
  const guardar = async (id: number, codigo: string | null) => {
    const r = await api("/api/siat/productos-servicios", "POST", { id_producto: id, codigo_producto_sin: codigo });
    if (r.ok) { setEdit((e) => { const n = { ...e }; delete n[id]; return n; }); await cargar(); }
    setMsg(r.ok ? (codigo ? "Código SIAT guardado" : "Código SIAT quitado") : err(r)); // después de cargar(), que limpia el mensaje
  };
  const sincronizar = async () => {
    setSinc(true); setMsg("Sincronizando catálogos con SIAT…");
    const r = await api("/api/siat/sincronizar", "POST", {});
    await catalogo(); await cargar(); setSinc(false); setMsg(r.ok ? "Catálogos sincronizados" : err(r));
  };
  return (
    <Marco icono="link" titulo="Homologación de productos — SIAT" sub="Vincula cada producto con su código del catálogo SIN para la facturación electrónica"
      acciones={<button type="button" className="st-btn" disabled={sinc} onClick={sincronizar}><Icono i="arrows-rotate" />Sincronizar catálogo</button>}>
      <datalist id="cat-sin">{cat.map((c) => <option key={c.id} value={c.codigo_producto}>{c.descripcion_producto}</option>)}</datalist>
      <Stats lista={[["Total productos", rows.length], ["Con código SIAT", con], ["Sin código SIAT", rows.length - con]]} />
      <div className="st-barra">
        <select className="st-campo" value={filtro} onChange={(e) => setFiltro(e.target.value)}><option value="todos">Todos los productos</option><option value="con">Con código SIAT</option><option value="sin">Sin código SIAT</option></select>
        <input className="st-campo" placeholder="Buscar por nombre o código…" value={q} onChange={(e) => setQ(e.target.value)} />
        <button type="button" className="st-btn claro" onClick={cargar}><Icono i="rotate-right" />Refrescar</button>
      </div>
      <Msg m={msg} err={!/guardado|quitado|sincronizad|Sincronizando/i.test(msg)} />
      {cargando ? <div>Cargando productos…</div> : (
        // Tabla HTML normal: la compartida (jspreadsheet) no conserva el valor ni el evento de un <input> dentro de una celda.
        <div style={{ overflow: "auto", maxHeight: "65vh" }}>
          <table className="table table-sm st-fichas" style={{ width: "100%", fontSize: 12.5 }}>
            <thead><tr><th>Nombre genérico</th><th>Nombre comercial</th><th>Cód. interno</th><th>Código SIAT actual</th><th>Asignar código SIN</th><th /></tr></thead>
            <tbody>
              {!vis.length && <tr><td colSpan={6}>Sin registros.</td></tr>}
              {vis.map((r) => (
                <tr key={r.id}>
                  <td data-t="Genérico">{r.nombre_generico ?? ""}</td><td data-t="Comercial">{r.nombre_comercial ?? ""}</td><td data-t="Cód. interno">{r.codigo}</td><td data-t="Código SIAT">{r.codigo_producto_sin || "SIN ASIGNAR"}</td>
                  <td><input list="cat-sin" className="st-campo" style={{ width: 130 }} maxLength={100} aria-label={`Código SIN para ${r.nombre_comercial || r.nombre_generico || r.codigo}`}
                    value={edit[r.id] ?? ""} placeholder="código" onChange={(e) => { setEdit({ ...edit, [r.id]: e.target.value }); setBusca(e.target.value.trim()); }} /></td>
                  <td style={{ whiteSpace: "nowrap" }}><button type="button" disabled={!edit[r.id]?.trim()} className="st-btn chico" onClick={() => guardar(r.id, edit[r.id].trim())}>Guardar</button>{" "}
                    {r.codigo_producto_sin && <button type="button" title="Quitar código" aria-label="Quitar código" className="st-btn chico rojo" onClick={async () => await confirm("¿Quitar el código SIAT de este producto?") && guardar(r.id, null)}>✕</button>}</td>
                </tr>))}
            </tbody>
          </table>
        </div>
      )}
    </Marco>
  );
}

export function Inspector() {
  const [d, setD] = React.useState<any>(null); const [msg, setMsg] = React.useState("");
  const [auto, setAuto] = React.useState(true);
  const [estado, setEstado] = React.useState(""); const [buscar, setBuscar] = React.useState("");
  const [det, setDet] = React.useState<any>(null); const [tab, setTab] = React.useState("xml");
  const [ver, setVer] = React.useState(false); const [pv, setPv] = React.useState("envelope");
  const turno = React.useRef(0); // al teclear en el buscador, una respuesta atrasada no debe pisar a la más nueva
  const cargar = React.useCallback(async () => {
    const n = ++turno.current;
    const r = await api(`/api/siat/inspector?estado=${estado}&buscar=${encodeURIComponent(buscar)}`);
    if (n !== turno.current) return;
    if (r.ok) setD(r.data); // con error se conserva lo último cargado
    setMsg(err(r));
  }, [estado, buscar]);
  React.useEffect(() => { void cargar(); if (!auto) return; const t = setInterval(cargar, 15000); return () => clearInterval(t); }, [cargar, auto]);
  const abrir = async (id: number) => { setTab("xml"); const r = await api(`/api/siat/inspector/${id}`); if (r.data?.factura) setDet(r.data.factura); else setMsg(err(r)); };
  const cerrar = React.useCallback(() => setDet(null), []);
  const c = d?.config;
  // Estructura del sobre SOAP que se manda en la recepción de una factura, con los valores actuales (sin token).
  const campos: [string, unknown][] = [["codigoAmbiente", d?.ambiente], ["codigoDocumentoSector", 1], ["codigoEmision", 1], ["codigoModalidad", d?.modalidad], ["codigoPuntoVenta", c?.codigo_punto_venta],
    ["codigoSistema", d?.codigo_sistema], ["codigoSucursal", c?.codigo_sucursal], ["cufd", "(CUFD vigente)"], ["cuis", c?.cuis], ["nit", d?.nit], ["tipoFacturaDocumento", 1],
    ["archivo", "(XML de la factura en gzip + base64)"], ["fechaEnvio", "(fecha y hora del envío)"], ["hashArchivo", "(SHA-256 del archivo)"]];
  const envelope = `<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:siat="https://siat.impuestos.gob.bo/">\n  <soapenv:Body>\n    <siat:recepcionFactura>\n      <SolicitudServicioRecepcionFactura>\n${campos.map(([k, v]) => `        <${k}>${v ?? ""}</${k}>`).join("\n")}\n      </SolicitudServicioRecepcionFactura>\n    </siat:recepcionFactura>\n  </soapenv:Body>\n</soapenv:Envelope>`;
  const resumen = det ? { id_factura: det.id_factura, numero: det.numero_factura, cuf: det.cuf, ambiente: det.codigo_ambiente_usado, sector: det.codigo_documento_sector, punto_venta: det.codigo_punto_venta,
    emision: det.codigo_emision, cuis: det.cuis_usado, cufd: det.cufd_usado, hash_xml: det.xml_hash } : {};
  const linea: [string, unknown][] = det ? [["Registro creado", det.created_at], ["CUF generado", det.fecha_generacion_cuf], ["Enviada al SIN", det.fecha_envio_siat], ["Respuesta del SIN", det.fecha_respuesta_siat], ["Última actualización", det.updated_at]] : [];
  return (
    <Marco icono="tower-broadcast" titulo="Monitor de envíos — lo que se manda al SIAT" sub="Datos de conexión y últimos envíos de facturas (solo lectura)"
      acciones={<>
        <button type="button" className="st-btn" onClick={() => setAuto(!auto)}><Icono i={auto ? "pause" : "play"} />{auto ? "Pausar monitor" : "Reanudar monitor"}</button>
        <button type="button" className="st-btn" onClick={cargar}><Icono i="rotate-right" />Refrescar</button>
      </>}>
      <Msg m={msg} err />
      {d && (
        <div className="st-grid">
          <Card t="Servicio" icono="server">Ambiente: {d.ambiente ?? "no definido"} · Modalidad: {d.modalidad}<div style={{ fontSize: 12, wordBreak: "break-all" }}>WSDL: {d.wsdl ?? "no configurado"}</div></Card>
          <Card t="Identificación" icono="id-card">NIT: {d.nit ?? "—"}<div>Sistema: {d.codigo_sistema ?? "—"}</div><div>Sucursal {c?.codigo_sucursal ?? "—"} · PV {c?.codigo_punto_venta ?? "—"}</div></Card>
          <Card t="CUIS / CUFD" icono="key">CUIS: {c?.cuis ?? "—"}<div>Vence: {fecha(c?.fecha_vigencia_cuis)}</div><div>CUFD vence: {fecha(c?.fecha_vigencia_cufd)}</div></Card>
        </div>
      )}
      <div className="st-card" style={{ padding: 0, overflow: "hidden" }}>
        <button type="button" onClick={() => setVer(!ver)} style={{ width: "100%", textAlign: "left", background: "none", border: "none", padding: 10, fontWeight: 700, color: "var(--primary-dark)", cursor: "pointer" }}>{ver ? "▾" : "▸"} Qué se envía al SIAT — estructura SOAP</button>
        {ver && <div style={{ background: "#0f1b2d", padding: 10 }}>
          <Pestanas lista={[["envelope", "Envelope SOAP"], ["params", "Parámetros"]]} activa={pv} onChange={setPv} />
          <Codigo texto={pv === "envelope" ? envelope : json(Object.fromEntries(campos))} />
        </div>}
      </div>
      <div className="st-barra">
        <select className="st-campo" value={estado} onChange={(e) => setEstado(e.target.value)}><option value="">Todos los estados</option><option value="ENVIADA">Enviada</option><option value="PENDIENTE">Pendiente</option><option value="EN_PAQUETE">En Paquete</option><option value="RECHAZADA">Rechazada</option><option value="VALIDADA">Validada</option><option value="OBSERVADA">Observada</option><option value="ANULADA">Anulada</option><option value="REVERTIDA">Revertida</option><option value="ERROR">Con Error</option></select>
        <input className="st-campo" placeholder="CUF o ID de factura" value={buscar} onChange={(e) => setBuscar(e.target.value)} />
      </div>
      <Tabla informe={{ titulo: "Monitor de envíos SIAT" }} cols={["ID", "Factura", "CUF", "Estado", "Recepción", "Envío", "Intentos", "Error", ""]}
        rows={(d?.facturas ?? []).map((f: any) => [f.id, f.id_factura, String(f.cuf ?? "").slice(0, 20) + "…", <Estado key="e" v={f.estado_siat} />, f.numero_recepcion ?? "", fecha(f.fecha_envio_siat), f.intentos_envio ?? 0, String(f.mensaje_error ?? "").slice(0, 80),
          <button type="button" key="v" className="st-btn chico" onClick={() => abrir(Number(f.id))}><Icono i="eye" />Ver</button>])} />
      {d?.facturas?.length === 0 && <div>No hay envíos con ese filtro.</div>}
      {det && (
        <Modal titulo={`Detalle factura SIAT ${det.numero_factura ?? "#" + det.id_factura}`} ancho={860} onClose={cerrar}>
          <Pestanas lista={[["xml", "XML Enviado"], ["soap", "Qué se envió"], ["resp", "Respuesta SIAT"], ["tl", "Timeline"]]} activa={tab} onChange={setTab} />
          {tab === "xml" && <Codigo texto={det.xml_generado ?? ""} />}
          {tab === "soap" && <Codigo texto={json(resumen)} />}
          {tab === "resp" && <>{det.mensaje_error && <p style={{ color: "#f1948a" }}>{det.mensaje_error}</p>}<Codigo texto={json(det.respuesta_siat)} /></>}
          {tab === "tl" && <ul>{linea.map(([t, v]) => <li key={t}>{t}: {fecha(v)}</li>)}<li>Intentos de envío: {det.intentos_envio ?? 0}</li></ul>}
        </Modal>)}
    </Marco>
  );
}

export function Masiva() {
  const [pend, setPend] = React.useState<any[]>([]); const [lotes, setLotes] = React.useState<any[]>([]);
  const [aviso, setAviso] = React.useState({ t: "", e: false }); const [tab, setTab] = React.useState<"pend" | "lotes">("pend");
  const setMsg = React.useCallback((t: string, e = true) => setAviso({ t, e }), []);
  const [cufd, setCufd] = React.useState<any>(null);
  const [envio, setEnvio] = React.useState(false); const [f, setF] = React.useState({ sector: "1", pv: "0", cantidad: "500" });
  const [busy, setBusy] = React.useState(false);
  const [det, setDet] = React.useState<any>(null); const [dt, setDt] = React.useState("params");
  const cargar = React.useCallback(async () => {
    const [p, l, s] = await Promise.all([api("/api/siat/masiva/pendientes"), api("/api/siat/masiva/lotes"), api("/api/siat/panel")]);
    setPend(p.data?.data ?? []); setLotes(l.data?.data ?? []); setCufd(s.data?.cufd ?? null); setMsg(err(p) || err(l));
  }, [setMsg]);
  React.useEffect(() => { void cargar(); }, [cargar]);
  // Al abrir el envío, sector y punto de venta salen de la primera factura pendiente
  const abrirEnvio = () => { if (pend[0]) setF((x) => ({ ...x, sector: String(pend[0].codigo_documento_sector ?? 1), pv: String(pend[0].codigo_punto_venta ?? 0) })); setEnvio(true); };
  const cerrarEnvio = React.useCallback(() => setEnvio(false), []);
  const cerrarDet = React.useCallback(() => setDet(null), []);
  const elegidas = pend.filter((r) => Number(r.codigo_documento_sector ?? 1) === Number(f.sector) && Number(r.codigo_punto_venta ?? 0) === Number(f.pv))
    .slice(0, Math.max(0, Math.min(500, Number(f.cantidad) || 0))).map((r) => Number(r.id_factura));
  const ver = async (id: number) => { setDt("params"); const r = await api(`/api/siat/masiva/detalle/${id}`); if (r.data?.lote) setDet(r.data); else setMsg(err(r)); };
  const enviar = async () => {
    setBusy(true); setMsg("Enviando lote a SIAT…", false);
    const r = await api("/api/siat/masiva/enviar", "POST", { ids: elegidas, sector: Number(f.sector), pv: Number(f.pv) });
    setBusy(false); setEnvio(false); await cargar(); setMsg(r.data?.message ?? r.data?.mensaje ?? r.data?.error ?? (r.ok ? "Lote enviado" : err(r)), !r.ok || r.data?.success === false);
    if (r.data?.id_paquete) await ver(Number(r.data.id_paquete));
  };
  const validar = async (id: number) => {
    if (!await confirm(`¿Validar recepción del lote #${id} en SIAT? (puede tardar hasta 2 minutos)`)) return;
    const r = await api(`/api/siat/masiva/validar/${id}`, "POST"); await cargar(); setMsg(r.data?.message ?? r.data?.mensaje ?? r.data?.error ?? (r.ok ? (r.data?.success ? "Lote validado por SIAT" : "Validación solicitada") : err(r)), !r.ok || r.data?.success === false);
  };
  const l = det?.lote;
  return (
    <Marco icono="layer-group" titulo="Emisión masiva SIAT — Computarizada en línea"
      acciones={<button type="button" className="st-btn" title="Enviar lote de facturas pendientes al SIAT por emisión masiva" onClick={abrirEnvio}><Icono i="paper-plane" />Enviar lote masivo</button>} sub={cufd ? `CUFD activo (vence ${cufd.fecha_vigencia}): ${String(cufd.codigo).slice(0, 24)}…` : "Sin CUFD activo"}>
      <Stats lista={[["Pendientes", pend.length], ["Lotes", lotes.length], ["Validados", lotes.filter((x) => x.estado_paquete === "validado").length], ["Con error", lotes.filter((x) => ["rechazado", "observado", "error"].includes(x.estado_paquete)).length]]} />
      <div className="st-barra">
        <button type="button" className={`st-tab${tab === "pend" ? " on" : ""}`} onClick={() => setTab("pend")}><Icono i="hourglass-half" />Facturas pendientes ({pend.length})</button>
        <button type="button" className={`st-tab${tab === "lotes" ? " on" : ""}`} onClick={() => setTab("lotes")}><Icono i="inbox" />Historial de lotes ({lotes.length})</button>
        <button type="button" className="st-btn claro chico" style={{ marginLeft: "auto" }} onClick={cargar}><Icono i="rotate-right" />Refrescar</button>
      </div>
      <Msg m={aviso.t} err={aviso.e} />
      {tab === "pend" ? (pend.length ? <Tabla informe={{ titulo: "Emisión masiva - facturas pendientes" }} cols={["ID", "Factura", "CUF", "Sector", "PV", "Estado"]} rows={pend.map((r) => [r.id, r.id_factura, String(r.cuf ?? "").slice(0, 16) + "…", r.codigo_documento_sector ?? 1, r.codigo_punto_venta ?? 0, <Estado key="e" v={r.estado_general} />])} /> : <div>Sin facturas pendientes.</div>)
        : <Tabla informe={{ titulo: "Emisión masiva - envíos" }} cols={["ID", "Facturas", "Estado", "Recepción", "Creado", ""]} rows={lotes.map((r) => [r.id, r.cantidad_facturas, <Estado key="e" v={r.estado_paquete} />, r.codigo_recepcion ?? "", fecha(r.created_at),
          <span key="a"><button type="button" className="st-btn chico" onClick={() => ver(Number(r.id))}><Icono i="terminal" />Ver</button>{" "}
            {r.codigo_recepcion && r.estado_paquete !== "validado" && <button className="st-btn chico ambar" onClick={() => validar(Number(r.id))}>Validar</button>}</span>])} />}
      {envio && (
        <Modal titulo="Enviar lote masivo" onClose={cerrarEnvio}>
          <Etiqueta t="SECTOR DOCUMENTO"><select style={campoM} value={f.sector} onChange={(e) => setF({ ...f, sector: e.target.value })}><option value="1">1 · Factura compra-venta</option><option value="35">35 · Compra-venta bonificaciones</option></select></Etiqueta>
          <Etiqueta t="PUNTO DE VENTA"><input style={campoM} type="number" min={0} value={f.pv} onChange={(e) => setF({ ...f, pv: e.target.value })} /></Etiqueta>
          <Etiqueta t="CANTIDAD DE FACTURAS * (máx. 500)"><input style={campoM} type="number" min={1} max={500} value={f.cantidad} onChange={(e) => setF({ ...f, cantidad: e.target.value })} /></Etiqueta>
          <p>Se enviarán <b>{elegidas.length}</b> factura(s) pendientes.</p>
          <button className="st-btn" disabled={busy || !elegidas.length} onClick={enviar}>Confirmar envío</button>
        </Modal>)}
      {det && (
        <Modal titulo={`Lote masivo #${l.id}`} ancho={860} onClose={cerrarDet}>
          <Pestanas lista={[["params", "Parámetros"], ["response", "XML Response"], ["parsed", "Respuesta"], ["facturas", "Facturas XML"]]} activa={dt} onChange={setDt} />
          {dt === "params" && <Codigo texto={json({ codigoDocumentoSector: l.codigo_documento_sector, codigoPuntoVenta: l.codigo_punto_venta, codigoEmision: 3, tipoFacturaDocumento: l.tipo_factura_documento, cantidadFacturas: l.cantidad_facturas, hashArchivo: l.hash_paquete, cuis: l.cuis_paquete, cufd: l.cufd_paquete, fechaEnvio: l.fecha_envio ?? l.respuesta_siat?.fecha_envio_real ?? null })} />}
          {dt === "response" && <Codigo texto={json(l.respuesta_siat)} />}
          {dt === "parsed" && <ul><li>Estado: {l.estado_paquete}</li><li>Código de recepción: {l.codigo_recepcion ?? "—"}</li><li>Procesadas: {l.cantidad_procesadas ?? 0} · Exitosas: {l.cantidad_exitosas ?? 0} · Rechazadas: {l.cantidad_rechazadas ?? 0}</li><li>Error: {l.mensaje_error ?? "—"}</li></ul>}
          {dt === "facturas" && !det.facturas.length && <p>Este lote no conserva los XML de sus facturas (lote anterior, o rechazado y devuelto a pendientes).</p>}
          {dt === "facturas" && det.facturas.map((x: any) => <details key={x.id} style={{ marginBottom: 6 }}><summary style={{ cursor: "pointer" }}>Factura #{x.id_factura} · {x.estado_siat ?? "—"}</summary><Codigo texto={x.xml_generado ?? ""} /></details>)}
        </Modal>)}
    </Marco>
  );
}

export function Solucionador() {
  const [d, setD] = React.useState<any>(null); const [msg, setMsg] = React.useState(""); const [busy, setBusy] = React.useState(false);
  const [q, setQ] = React.useState(""); const [found, setFound] = React.useState<any[] | null>(null); const [sel, setSel] = React.useState<any>(null);
  const [pasos, setPasos] = React.useState<string[]>([]);
  const diag = React.useCallback(async () => { setBusy(true); const r = await api("/api/siat/solucionador"); setD(r.data); setMsg(err(r)); setBusy(false); }, []);
  const reparar = async () => {
    if (!await confirm("Reparar ahora: modifica SOLO la base local (no llama al SIN). ¿Continuar?")) return;
    setBusy(true); setPasos([]); const r = await api("/api/siat/solucionador", "POST", {}); setD(r.data); setMsg(err(r) || "Reparación aplicada"); setBusy(false);
  };
  const todo = async () => {
    if (!await confirm("Esto repara la base, renueva el CUFD si hace falta, arma los paquetes pendientes y los envía a SIAT. ¿Continuar?")) return;
    setBusy(true); setPasos([]); const r = await api("/api/siat/solucionador/todo", "POST", {});
    if (r.ok) { setD(r.data); setPasos(r.data?.pasos ?? []); } setMsg(err(r) || "Proceso terminado"); setBusy(false);
  };
  const buscar = async () => { const r = await api(`/api/siat/solucionador/buscar?q=${encodeURIComponent(q)}`); setFound(r.data?.facturas ?? []); setSel(null); if (!r.ok) setMsg(err(r)); };
  React.useEffect(() => { void diag(); }, [diag]);
  const hs: any[] = d?.hallazgos ?? [];
  return (
    <Marco icono="screwdriver-wrench" titulo="Solucionador de envío SIAT" sub="Detecta lo que bloquea el envío de paquetes (paquetes atascados, facturas huérfanas, eventos sin respuesta…).">
      <div className="st-card">
        <h6><Icono i="magnifying-glass" />Buscar una factura</h6>
        <form className="st-barra" onSubmit={(e) => { e.preventDefault(); void buscar(); }}>
          <input type="search" className="st-campo" style={{ flex: 1, minWidth: 200 }} placeholder="Número, ID, CUF, cliente, NIT o código de recepción" value={q} onChange={(e) => setQ(e.target.value)} />
          <button type="submit" className="st-btn">Buscar</button>
        </form>
        {found && !found.length && <div style={{ marginTop: 6 }}>Sin resultados.</div>}
        {!!found?.length && <Tabla cols={["ID", "Número", "Fecha", "Estado", "Estado SIAT", ""]} rows={found.map((x) => [x.id, x.numero_factura, fecha(x.fecha_emision), <Estado key="a" v={x.estado} />, <Estado key="b" v={x.estado_envio ?? x.estado_siat} />,
          <button type="button" key="d" className="st-btn chico" onClick={() => setSel(x)}>Detalle</button>])} />}
        {sel && <div style={{ fontSize: 13, marginTop: 8, wordBreak: "break-all" }}>
          <b>Factura {sel.numero_factura} (#{sel.id})</b><div>CUF: {sel.cuf ?? "—"}</div><div>Recepción: {sel.numero_recepcion ?? "—"} · Paquete: {sel.paquete_id ?? "—"} · Intentos: {sel.intentos_envio ?? 0}</div>
          <div>Error: {sel.mensaje_error ?? "sin errores registrados"}</div></div>}
      </div>
      <div className="st-barra">
        <button type="button" className="st-btn" disabled={busy} onClick={diag}><Icono i="stethoscope" />Diagnosticar</button>
        <button type="button" className="st-btn" disabled={busy} onClick={reparar}><Icono i="wrench" />Reparar ahora</button>
        <button type="button" className="st-btn ambar" disabled={busy} onClick={todo} title="Repara, renueva CUFD, arma paquetes y envía a SIAT">Solucionar todo (envía a SIAT)</button>
      </div>
      <Msg m={busy ? "Procesando…" : msg} err={!!msg && !busy} />
      {!!pasos.length && <ul>{pasos.map((p) => <li key={p}>{p}</li>)}</ul>}
      {d && <div>Hallazgos: <b>{hs.length}</b> · Acción manual: <b>{hs.filter((h) => h.manual).length}</b> · Reparados: <b>{hs.reduce((s, h) => s + (h.reparados ?? 0), 0)}</b></div>}
      {d?.chequeosConError && Object.keys(d.chequeosConError).length > 0 && <Msg err m={"Chequeos con error: " + Object.entries(d.chequeosConError).map(([k, v]) => `${k}: ${v}`).join(" · ")} />}
      {d && !hs.length && <div>✅ Sin hallazgos.</div>}
      {hs.map((h) => (
        <div key={h.codigo} className="st-card" style={{ borderLeft: `5px solid ${h.severidad === "alta" ? "var(--danger)" : h.severidad === "media" ? "var(--warning)" : "#94a3b8"}` }}>
          <b>{h.titulo}</b> <span style={{ fontSize: 12, opacity: 0.7 }}>({h.severidad}{h.manual ? " · acción manual" : ""})</span>
          <div style={{ fontSize: 13 }}>{h.accion}</div>
          <div style={{ fontSize: 12, opacity: 0.7 }}>{h.ids.length} afectado(s): {h.ids.slice(0, 15).join(", ")}{h.ids.length > 15 ? "…" : ""}{h.reparados ? ` · reparados: ${h.reparados}` : ""}</div>
        </div>
      ))}
    </Marco>
  );
}
