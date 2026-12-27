"use client";
/** Port de test/panel_casos.blade.php. «Emitir todos» va caso por caso desde el navegador para no exceder el tiempo del servidor. */
import React, { useCallback, useEffect, useRef, useState } from "react";
import { pedirCodigo } from "../../siat/acceso";
import { Cabecera, EstilosSiat, Estado, Icono, Stats } from "../../siat/estilos";
import Modal, { Codigo } from "../../siat/Modal";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Caso = { id: number; cp: string; enunciado: string; modulo: string; total: string; estado: string };
async function api(accion: string, body?: unknown) {
  const r = await fetch(`/api/siat-test/${accion}`, body === undefined ? undefined : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  return { status: r.status, data: await r.json().catch(() => ({})) as any };
}
// ENVIADA y REVERTIDA ya están en el SIN: no se reenvían
const OK = ["EMITIDA", "ACEPTADA", "VALIDADA", "ENVIADA", "REVERTIDA"];
const MAL = ["RECHAZADA", "SOAP_ERROR", "ERROR_CONEXION", "ERROR", "VALIDACION_FALLIDA", "OBSERVADA", "ANULADA"];
const grupo = (e: string) => (OK.includes(e) ? "ok" : MAL.includes(e) ? "mal" : "pen");
const emitible = (e: string) => grupo(e) !== "ok" && e !== "ANULADA";

export default function Casos() {
  const [casos, setCasos] = useState<Caso[] | null>(null);
  const [bloqueo, setBloqueo] = useState<"codigo" | "" >("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState("");
  const [ver, setVer] = useState({ ok: true, mal: true, pen: true });
  const [det, setDet] = useState<any>(null);
  const [ticket, setTicket] = useState(0);
  const parar = useRef(false);
  const marco = useRef<HTMLIFrameElement>(null);

  const cargar = useCallback(async () => {
    const r = await api("listar");
    if (r.status === 200) { setCasos(r.data.data ?? []); setBloqueo(""); return; }
    setCasos([]);
    if (r.data.codigo === "ACCESO_AVANZADO_REQUERIDO") setBloqueo("codigo");
    else setMsg(r.data.message ?? r.data.error ?? `Error ${r.status}`);
  }, []);
  useEffect(() => { void Promise.resolve().then(cargar); }, [cargar]);
  useEffect(() => () => { parar.current = true; }, []);

  const preparar = async (accion: "generar" | "reintegrar") => {
    const pregunta = accion === "generar" ? "¿Crear las facturas de prueba que falten? Quedan en la base como pendientes de SIAT."
      : "¿Anular los casos que nunca se enviaron al SIAT y generarlos de nuevo?";
    if (!await confirm(pregunta)) return;
    setBusy(true); setMsg("Generando casos… puede tardar varios minutos.");
    const r = await api(accion, {});
    setMsg(r.data.success ? `${r.data.total} casos creados.` : r.data.error ?? r.data.message ?? `Error ${r.status}`);
    await cargar(); setBusy(false);
  };
  const emitirUno = async (id: number) => {
    const r = await api("emitir", { id });
    return r.data.success ? "" : String(r.data.error ?? r.data.message ?? `Error ${r.status}`);
  };
  const emitir = async (c: Caso) => {
    if (!await confirm(`¿Emitir el caso ${c.cp} al SIAT (Pruebas)?`)) return;
    setBusy(true); setMsg(`Emitiendo ${c.cp}…`);
    const error = await emitirUno(c.id);
    setMsg(error ? `${c.cp}: ${error}` : `${c.cp} emitido.`);
    await cargar(); setBusy(false);
  };
  const emitirTodos = async () => {
    const lista = (casos ?? []).filter((c) => emitible(c.estado));
    if (!lista.length) { setMsg("No hay casos pendientes por emitir."); return; }
    if (!await confirm(`¿Emitir ${lista.length} casos al SIAT (Pruebas), uno por uno? Puede tardar varios minutos.`)) return;
    parar.current = false; setBusy(true);
    let mal = 0, n = 0;
    for (const c of lista) {
      if (parar.current) break;
      setMsg(`Emitiendo ${++n} de ${lista.length} (${c.cp}) — errores: ${mal}`);
      if (await emitirUno(c.id)) mal++;
    }
    setMsg(`Terminado: ${n} enviados, ${mal} con error.`);
    await cargar(); setBusy(false);
  };
  const abrir = async (c: Caso) => { const r = await api(`detalle?id=${c.id}`); if (r.data.success) setDet({ ...r.data, cp: c.cp }); else setMsg(r.data.error ?? `Error ${r.status}`); };

  const t = q.trim().toLowerCase();
  const visibles = (casos ?? []).filter((c) => ver[grupo(c.estado)] && (!t || c.cp.toLowerCase().includes(t) || c.enunciado.toLowerCase().includes(t)));
  const modulos = [...new Set(visibles.map((c) => c.modulo))].sort();
  const cuenta = (g: string) => (casos ?? []).filter((c) => grupo(c.estado) === g).length;

  return (
    <div className="st-wrap">
      <EstilosSiat />
      <Cabecera icono="flask" titulo="Panel de pruebas SIAT — Todos los CP" sub="Solo ambiente de Pruebas / Piloto. Se emite con el punto de venta seleccionado.">
        <button type="button" className="st-btn" disabled={busy || !!bloqueo} onClick={() => preparar("generar")}><Icono i="plus" />Generar</button>
        <button type="button" className="st-btn" disabled={busy || !!bloqueo} onClick={() => preparar("reintegrar")}><Icono i="rotate" />Reintegrar</button>
        <button type="button" className="st-btn" disabled={busy || !casos?.length} onClick={emitirTodos}><Icono i="play" />Emitir todos</button>
        {busy && <button type="button" className="st-btn" onClick={() => { parar.current = true; }}><Icono i="stop" />Detener</button>}
      </Cabecera>
      <Stats lista={[["Casos", casos?.length ?? 0], ["Emitidos", cuenta("ok")], ["Con error", cuenta("mal")], ["Pendientes", cuenta("pen")]]} />
      <div className="st-barra">
        <input className="st-campo" placeholder="Buscar CP o enunciado…" value={q} onChange={(e) => setQ(e.target.value)} />
        {([["pen", "Pendientes"], ["ok", "Emitidos"], ["mal", "Con error"]] as const).map(([k, n]) => (
          <button key={k} type="button" className={`st-tab${ver[k] ? " on" : ""}`} onClick={() => setVer({ ...ver, [k]: !ver[k] })}>{n}</button>))}
        <button type="button" className="st-btn claro chico" style={{ marginLeft: "auto" }} onClick={cargar}><Icono i="rotate-right" />Refrescar</button>
      </div>
      {msg && <div className="st-msg">{msg}</div>}
      {bloqueo === "codigo" && <div><button type="button" className="st-btn" onClick={async () => { if (await pedirCodigo()) void cargar(); }}><Icono i="lock-open" />Desbloquear con código</button></div>}
      {casos === null ? <div>Cargando…</div> : !bloqueo && !casos.length ? <div>Sin casos. Pulse «Generar».</div> : modulos.map((m) => {
        const items = visibles.filter((c) => c.modulo === m);
        return (
          <details key={m} className="st-card" open>
            <summary style={{ cursor: "pointer", fontWeight: 700 }}>{m} <small>({items.length})</small></summary>
            {items.map((c) => (
              <div key={c.id} style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", padding: "6px 0", borderTop: "1px solid var(--border-color)", marginTop: 6 }}>
                <span className="st-badge info">{c.cp}</span><span style={{ flex: "1 1 200px" }}>{c.enunciado}</span>
                <Estado v={c.estado} /><small>Bs {c.total}</small>
                <button type="button" className="st-btn chico" disabled={busy || !emitible(c.estado)} onClick={() => emitir(c)}>Emitir</button>
                <button type="button" className="st-btn chico claro" onClick={() => setTicket(c.id)}>Ticket</button>
                <button type="button" className={`st-btn chico ${grupo(c.estado) === "mal" ? "rojo" : "claro"}`} onClick={() => abrir(c)}>Detalle / XML</button>
              </div>
            ))}
          </details>
        );
      })}
      {det && (
        <Modal titulo={`${det.cp} — detalle`} ancho={760} onClose={() => setDet(null)}>
          <p>Estado: {det.estado} · Total: Bs {det.total}</p>
          {det.cuf && <p style={{ wordBreak: "break-all" }}>CUF: {det.cuf}</p>}
          {det.codigo_recepcion && <p>Código de recepción: {det.codigo_recepcion}</p>}
          {det.mensaje_error && <div className="st-msg err">{det.mensaje_error}</div>}
          {det.xml ? <Codigo texto={det.xml} /> : <p>El XML se genera al emitir.</p>}
        </Modal>)}
      {ticket > 0 && (
        <Modal titulo="Ticket de factura" ancho={480} onClose={() => setTicket(0)}>
          <iframe ref={marco} title="Ticket" src={`/factura/imprimir/${ticket}`} style={{ width: "100%", height: 460, border: 0, background: "#fff" }} />
          <button type="button" className="st-btn" onClick={() => marco.current?.contentWindow?.print()}><Icono i="print" />Imprimir</button>
        </Modal>)}
    </div>
  );
}
