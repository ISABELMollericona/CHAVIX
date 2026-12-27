"use client";
import { useCallback, useEffect, useState } from "react";
import { pedirCodigo } from "../../siat/acceso";
import { Cabecera, EstilosSiat, Icono } from "../../siat/estilos";

/* eslint-disable @typescript-eslint/no-explicit-any */
const fN = (n: number) => "F-" + String(n).padStart(6, "0");

export default function Numeracion() {
  const [d, setD] = useState<any>(null);
  const [val, setVal] = useState<Record<number, string>>({});
  const [msg, setMsg] = useState<{ t: string; ok: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  const cargar = useCallback(async () => {
    const r = await fetch("/api/siat-config/numeracion"); const j = await r.json().catch(() => ({}));
    if (!j.success) { setMsg({ t: "No se pudo cargar la numeración: " + (j.message ?? `Error ${r.status}`), ok: false }); return; }
    setD(j); setVal(Object.fromEntries(j.ambientes.map((a: any) => [a.ambiente, String(a.ultimo)])));
  }, []);
  useEffect(() => { void Promise.resolve().then(cargar); }, [cargar]);

  const enviar = async (ambiente: number) => {
    const body = JSON.stringify({ ambiente, ultimo: val[ambiente] === "" ? null : Number(val[ambiente]) });
    const post = () => fetch("/api/siat-config/numeracion", { method: "POST", headers: { "Content-Type": "application/json" }, body });
    let r = await post(), j = await r.json().catch(() => ({}));
    if (j.codigo === "ACCESO_AVANZADO_REQUERIDO" && (await pedirCodigo())) { r = await post(); j = await r.json().catch(() => ({})); }
    return j;
  };
  const guardar = async () => {
    const cambios = d.ambientes.filter((a: any) => val[a.ambiente] !== String(a.ultimo));
    if (!cambios.length) { setMsg({ t: "No había cambios que guardar.", ok: true }); return; }
    // Se valida todo antes de enviar: así no se pide el código por un dato que igual se rechazaría.
    for (const a of cambios) {
      const t = val[a.ambiente] ?? "", n = Number(t);
      const error = t === "" ? "Es obligatorio."
        : !Number.isInteger(n) || n < 0 || n > 2_000_000_000 ? "Debe ser un número entero entre 0 y 2.000.000.000."
        : n < a.mayor_usado ? `Ya existen facturas hasta el número ${a.mayor_usado}: no puede ser menor.` : null;
      if (error) { setMsg({ t: `No se guardó nada. ${a.nombre}: ${error}`, ok: false }); return; }
    }
    setBusy(true);
    try {
      const guardados: string[] = [];
      for (const a of cambios) {
        const j = await enviar(a.ambiente);
        if (!j.success) {
          const previo = guardados.length ? `Sí se guardó: ${guardados.join(", ")}. ` : "";
          setMsg({ t: `${previo}No se guardó el número de ${a.nombre}. ${(j.errores ?? [j.message ?? "Error al guardar"]).join(" ")}`, ok: false }); return;
        }
        guardados.push(a.nombre);
        // El guardado pasa a ser el valor de partida: al reintentar no se reenvía.
        setD((x: any) => ({ ...x, ambientes: x.ambientes.map((o: any) => (o.ambiente === a.ambiente ? { ...o, ultimo: Number(val[a.ambiente]) } : o)) }));
      }
      await cargar();
      setMsg({ t: "Numeración guardada. La próxima factura usará el número indicado + 1.", ok: true });
    } finally { setBusy(false); }
  };

  return (
    <div className="st-wrap" style={{ maxWidth: 940, margin: "0 auto" }}>
      <EstilosSiat />
      <Cabecera icono="hashtag" titulo="Numeración de facturas SIAT" sub="Contador propio de facturas, distinto de las notas de venta (que salen con el id de la venta)" />
      <div className="st-card">
        <p style={{ fontSize: 12, color: "var(--text-secondary)" }}>Escriba el <strong>último número de factura ya usado</strong>: la próxima factura será ese número + 1. Las notas de venta no gastan este contador. Cada ambiente (Pruebas / Producción) lleva el suyo.</p>
        {!d && !msg && <p>Cargando numeración…</p>}
        {d && (
          <>
            <div style={{ overflowX: "auto" }}>
              <table className="table table-sm" style={{ width: "100%", fontSize: 12.5 }}>
                <thead><tr><th>Ambiente</th><th>Último número usado *</th><th>Próxima factura</th><th>Mayor ya emitido</th></tr></thead>
                <tbody>{d.ambientes.map((a: any) => {
                  const n = parseInt(val[a.ambiente] ?? "", 10);
                  return (
                    <tr key={a.ambiente}>
                      <td><strong>{a.nombre}</strong> {a.activo && <span className="st-badge ok">ambiente activo</span>}</td>
                      <td><input type="number" min={0} step={1} required aria-label={`Último número usado en ${a.nombre}`} className="st-campo" readOnly={!d.puede_editar} value={val[a.ambiente] ?? ""} onChange={(e) => setVal({ ...val, [a.ambiente]: e.target.value })} /></td>
                      <td><strong>{Number.isFinite(n) && n >= 0 ? fN(n + 1) : "—"}</strong></td>
                      <td>{a.mayor_usado}</td>
                    </tr>);
                })}</tbody>
              </table>
            </div>
            {d.puede_editar ? <button type="button" className="st-btn" disabled={busy} onClick={guardar}><Icono i="floppy-disk" />Guardar números</button> : <span style={{ fontSize: 12 }}>Solo lectura: no tiene permiso para modificar la numeración</span>}
          </>
        )}
        {msg && <div className={`st-msg${msg.ok ? "" : " err"}`} style={{ marginTop: 10 }}>{msg.t}</div>}
        {d?.historial?.length > 0 && (
          <details style={{ marginTop: 10, fontSize: 12.5 }}><summary style={{ cursor: "pointer" }}>Historial de cambios (últimos {d.historial.length})</summary>
            <ul>{d.historial.map((x: any, i: number) => <li key={i}>{x.fecha} — {x.usuario}: {x.ambiente === 1 ? "Producción" : "Pruebas"} {x.anterior ?? "∅"} → {x.nuevo}</li>)}</ul>
          </details>
        )}
      </div>
    </div>
  );
}
