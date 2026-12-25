"use client";
import React, { useCallback, useEffect, useState } from "react";
import { pedirCodigo } from "../../siat/acceso";
import { EstilosSiat, Icono } from "../../siat/estilos";

/* eslint-disable @typescript-eslint/no-explicit-any */
async function api(url: string, body?: unknown) {
  const r = await fetch(url, body === undefined ? undefined : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  return { status: r.status, data: await r.json().catch(() => ({})) as any };
}
const NOMBRE: Record<number, string> = { 1: "Producción", 2: "Pruebas / Piloto" };

/** Tarjeta «Configuración avanzada SIAT» de Configuraciones (port de partials/siat_servicios). */
export default function ServiciosSiat() {
  const [abierto, setAbierto] = useState<boolean | null>(null);
  const [msg, setMsg] = useState("");
  const [est, setEst] = useState<any>({ filas: [], servicios: [], historial: [] });
  const [amb, setAmb] = useState(2);
  const [f, setF] = useState({ token: "", codigo_sistema: "", nit: "", modalidad: "2", frase: "" });
  const [prueba, setPrueba] = useState<Record<string, string>>({});
  const [diag, setDiag] = useState<[boolean, string][] | null>(null);

  const poner = useCallback((d: any, a: number) => {
    setEst(d); setDiag(null); setPrueba({});
    const x = d.filas?.find((r: any) => Number(r.ambiente) === a);
    setF({ token: "", codigo_sistema: x?.codigo_sistema ?? "", nit: x?.nit ?? "", modalidad: String(x?.modalidad ?? 2), frase: "" });
  }, []);
  const cargar = useCallback(async () => {
    const r = await api("/api/siat-config/credenciales");
    setAbierto(r.status === 200);
    if (r.status === 200) { const a = r.data.activo ?? 2; setAmb(a); poner(r.data, a); }
    else if (r.status !== 403) setMsg("No se pudo cargar la configuración SIAT: " + (r.data.message ?? `Error ${r.status}`));
  }, [poner]);
  useEffect(() => { void Promise.resolve().then(cargar); }, [cargar]);

  const desbloquear = async () => { if (await pedirCodigo()) void cargar(); };
  const guardar = async () => {
    if (!await confirm(`¿Guardar y facturar en el ambiente ${NOMBRE[amb]}? No se contacta al SIN. Los campos vacíos no se modifican.`)) return;
    const r = await api("/api/siat-config/credenciales", { ambiente: amb, ...f, activar: true });
    setMsg(r.data.message ?? "Error al guardar.");
    if (r.status === 200) poner(r.data, amb);
    if (r.status === 403) setAbierto(false);
  };
  const probar = async (id: string) => {
    setPrueba((p) => ({ ...p, [id]: "Probando…" }));
    const r = await api("/api/siat-config/probar-conexion", { servicio: id });
    setPrueba((p) => ({ ...p, [id]: r.data.detalle ?? r.data.message ?? `Error ${r.status}` }));
    if (r.status === 403) setAbierto(false);
  };

  const fila = est.filas?.find((r: any) => Number(r.ambiente) === amb);
  const diagnosticar = () => setDiag([
    [!!fila?.tiene_token && !fila?.vencido, !fila?.tiene_token ? "Token: no guardado (se usaría el del servidor)" : fila.vencido ? `Token vencido el ${fila.vence}` : "Token guardado"],
    [!!fila?.codigo_sistema, fila?.codigo_sistema ? "Código de sistema guardado" : "Código de sistema sin guardar"],
    [/^\d{7,13}$/.test(fila?.nit ?? ""), fila?.nit ? `NIT ${fila.nit}` : "NIT sin guardar"],
    [!!fila?.modalidad, fila?.modalidad ? `Modalidad ${fila.modalidad}` : "Modalidad sin guardar"],
    [est.activo === amb, est.activo === amb ? "Es el ambiente activo" : "No es el ambiente activo"],
  ]);
  const campo = (et: string, k: "token" | "codigo_sistema" | "nit" | "frase", tipo = "text", ph = "") => (
    <label className="form-label w-100 mb-3">{et}
      <input className="form-control" type={tipo} autoComplete="new-password" placeholder={ph} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
    </label>
  );

  return (
    <div className="cfg-card">
      <EstilosSiat />
      <div className="cfg-card-header open">
        <div className="cfg-icon" style={{ background: "var(--primary-light)" }}><i className="fa-solid fa-link" style={{ color: "var(--primary-dark)" }} aria-hidden="true" /></div>
        <div><div className="cfg-title">Configuración avanzada SIAT (protegida con código)</div>
          <div className="cfg-subtitle">Servicios SOAP (WSDL y QR), ambiente y credenciales del SIN</div></div>
      </div>
      <div className="cfg-card-body show" style={{ display: "block" }}>
        {msg && <div className="st-msg" style={{ marginBottom: 10 }}>{msg}</div>}
        {abierto === false && <button type="button" className="st-btn" onClick={desbloquear}><Icono i="lock-open" />Desbloquear con código</button>}
        {abierto && (
          <div>
            <p><strong>Ambiente activo ahora: {est.activo ? NOMBRE[est.activo] : "sin definir"}</strong>
              {fila?.actualizado_por && <><br /><small>Último cambio: {fila.actualizado_por}, {fila.cuando}</small></>}</p>
            <label className="form-label w-100 mb-3">Ambiente para facturar (se activa al guardar)
              <select className="form-select" value={amb} onChange={(e) => { const a = Number(e.target.value); setAmb(a); poner(est, a); }}>
                <option value={2}>Pruebas (piloto)</option>
                <option value={1}>Producción</option>
              </select>
            </label>
            <div style={{ overflowX: "auto" }}>
              <table className="table table-sm" style={{ fontSize: 12.5 }}>
                <thead><tr><th>Servicio (nombre oficial del SIN)</th><th>Ruta / URL de {NOMBRE[amb]}</th><th /></tr></thead>
                <tbody>{(est.servicios ?? []).map((s: any) => (
                  <tr key={s.id}><td><strong>{s.nombre}</strong></td><td style={{ fontFamily: "monospace", wordBreak: "break-all" }}>{s.urls[amb]}</td>
                    <td>{est.activo === 2 && amb === 2 && <button type="button" className="st-btn claro chico" onClick={() => probar(s.id)}>Probar lectura del WSDL</button>}
                      {prueba[s.id] && <div style={{ fontSize: 11 }}>{prueba[s.id]}</div>}</td></tr>
                ))}</tbody>
              </table>
            </div>
            {campo("API Token (TokenApi)", "token", "password", fila?.tiene_token ? "Guardado: deje vacío para no cambiarlo" : "Sin guardar: se usa el del servidor")}
            {fila?.token_final && <p style={{ fontSize: 12, marginTop: -8 }}>Configurado (…{fila.token_final}) · {fila.vence ? <span style={{ color: fila.vencido ? "#b02a37" : undefined }}>{fila.vencido ? "VENCIDO el" : "vence el"} {fila.vence}</span> : "sin fecha legible"}</p>}
            {campo("Código de sistema", "codigo_sistema")}
            {campo("NIT", "nit")}
            <label className="form-label w-100 mb-3">Modalidad
              <select className="form-select" value={f.modalidad} onChange={(e) => setF({ ...f, modalidad: e.target.value })}>
                <option value="1">Electrónica en línea</option>
                <option value="2">Computarizada en línea</option>
              </select>
            </label>
            {amb === 1 && campo(`Las facturas irán a Impuestos de verdad. Escriba ${est.frase} para confirmar *`, "frase")}
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button type="button" className="st-btn" onClick={guardar}><Icono i="floppy-disk" />Guardar configuración</button>
              <button type="button" className="st-btn claro" onClick={diagnosticar}><Icono i="stethoscope" />Diagnóstico local (sin conexión)</button>
            </div>
            {diag && <ul style={{ listStyle: "none", padding: 0, marginTop: 10, fontSize: 12.5 }}>{diag.map(([ok, t]) => <li key={t}>{ok ? "✅" : "⚠️"} {t}</li>)}</ul>}
            {(est.historial ?? []).length > 0 && (
              <details style={{ marginTop: 10, fontSize: 12.5 }}><summary style={{ cursor: "pointer" }}>Historial de cambios (últimos {est.historial.length})</summary>
                <ul>{est.historial.map((h: any, i: number) => <li key={i}>{h.fecha} — {h.usuario}: {NOMBRE[h.datos?.ambiente] ?? ""} ({(h.datos?.campos ?? []).join(", ") || "ambiente"})</li>)}</ul>
              </details>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
