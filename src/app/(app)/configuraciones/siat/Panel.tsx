"use client";
import React, { useCallback, useEffect, useState } from "react";

/* eslint-disable @typescript-eslint/no-explicit-any */
async function api(url: string, body?: unknown) {
  const r = await fetch(url, body === undefined ? undefined : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  return { status: r.status, data: await r.json().catch(() => ({})) as any };
}

export default function Panel() {
  const [abierto, setAbierto] = useState<boolean | null>(null);
  const [codigo, setCodigo] = useState("");
  const [msg, setMsg] = useState("");
  const [est, setEst] = useState<any>({ filas: [] });
  const [amb, setAmb] = useState(2);
  const [f, setF] = useState({ token: "", codigo_sistema: "", nit: "", modalidad: "2", activar: false, frase: "" });

  const poner = useCallback((d: any, a: number) => {
    setEst(d);
    const x = d.filas?.find((r: any) => Number(r.ambiente) === a);
    setF({ token: "", codigo_sistema: x?.codigo_sistema ?? "", nit: x?.nit ?? "", modalidad: String(x?.modalidad ?? 2), activar: false, frase: "" });
  }, []);
  const cargar = useCallback(async () => {
    const r = await api("/api/siat-config/credenciales");
    setAbierto(r.status === 200);
    if (r.status === 200) { const a = r.data.activo ?? 2; setAmb(a); poner(r.data, a); }
  }, [poner]);
  useEffect(() => { void Promise.resolve().then(cargar); }, [cargar]);

  const pedir = async () => setMsg((await api("/api/acceso-avanzado/solicitar", {})).data.message ?? "Código enviado.");
  const verificar = async () => { const r = await api("/api/acceso-avanzado/verificar", { codigo }); setMsg(r.data.message ?? ""); if (r.data.success) void cargar(); };
  const guardar = async () => {
    const r = await api("/api/siat-config/credenciales", { ambiente: amb, ...f });
    setMsg(r.data.message ?? "Error al guardar.");
    if (r.status === 200) poner(r.data, amb);
    if (r.status === 403) setAbierto(false);
  };

  const fila = est.filas?.find((r: any) => Number(r.ambiente) === amb);
  const campo = (et: string, k: "token" | "codigo_sistema" | "nit" | "frase", tipo = "text", ph = "") => (
    <label className="form-label w-100 mb-3">{et}
      <input className="form-control" type={tipo} autoComplete="new-password" placeholder={ph} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
    </label>
  );

  return (
    <div className="container py-3" style={{ maxWidth: 640 }}>
      <h4>Servicios SIAT: credenciales</h4>
      <p><a href="/modulo/configuraciones">← Volver a Configuraciones</a></p>
      {msg && <div className="alert alert-info">{msg}</div>}
      {abierto === false && (
        <div>
          <p>Para ver o cambiar esta configuración se necesita el código que se envía al correo autorizado.</p>
          <button className="btn btn-outline-primary mb-3" onClick={pedir}>Enviar código al correo</button>
          <input className="form-control mb-2" inputMode="numeric" placeholder="Código" value={codigo} onChange={(e) => setCodigo(e.target.value)} />
          <button className="btn btn-primary" onClick={verificar}>Verificar</button>
        </div>
      )}
      {abierto && (
        <div>
          <label className="form-label w-100 mb-3">Ambiente que se edita
            <select className="form-select" value={amb} onChange={(e) => { const a = Number(e.target.value); setAmb(a); poner(est, a); }}>
              <option value={2}>Pruebas (piloto)</option>
              <option value={1}>Producción</option>
            </select>
          </label>
          <p>Ambiente activo ahora: <b>{est.activo === 1 ? "PRODUCCIÓN" : est.activo === 2 ? "Pruebas" : "sin definir"}</b>
            {fila?.actualizado_por && <><br /><small>Último cambio: {fila.actualizado_por}, {fila.cuando}</small></>}</p>
          {campo("API Token (TokenApi)", "token", "password", fila?.tiene_token ? "Guardado: deje vacío para no cambiarlo" : "Sin guardar: se usa el del servidor")}
          {campo("Código de sistema", "codigo_sistema")}
          {campo("NIT", "nit")}
          <label className="form-label w-100 mb-3">Modalidad
            <select className="form-select" value={f.modalidad} onChange={(e) => setF({ ...f, modalidad: e.target.value })}>
              <option value="1">Electrónica en línea</option>
              <option value="2">Computarizada en línea</option>
            </select>
          </label>
          <label className="d-block mb-3"><input type="checkbox" checked={f.activar} onChange={(e) => setF({ ...f, activar: e.target.checked })} /> Usar este ambiente para facturar</label>
          {f.activar && amb === 1 && campo(`Las facturas irán a Impuestos de verdad. Escriba ${est.frase} para confirmar`, "frase")}
          <button className="btn btn-primary" onClick={guardar}>Guardar</button>
        </div>
      )}
    </div>
  );
}
