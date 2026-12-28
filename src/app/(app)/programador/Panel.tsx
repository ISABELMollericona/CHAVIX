"use client";

import { useCallback, useEffect, useState, type ReactNode, type SubmitEvent } from "react";
import { useRouter } from "next/navigation";

type Estado = {
  base: string;
  pendientes: { id: string; nombre: string; sentencias: string[]; rechazo: string | null }[];
  aplicadas: { id: string; nombre: string; fecha: string }[];
};
type Resultado = { id: string; ok: boolean; mensaje: string };

const CSS = `.pg{max-width:860px;margin:0 auto;padding:16px;display:flex;flex-direction:column;gap:14px}
.pg h1{font-size:22px;margin:0}
.pg h2{font-size:16px;margin:0 0 8px}
.pg p{margin:0 0 8px}
.pg ul,.pg ol{margin:0;padding-left:20px}
.pg li{margin-bottom:4px}
.pg code,.pg pre{text-transform:none!important;overflow-wrap:anywhere}
.pg pre{white-space:pre-wrap;overflow-wrap:anywhere;background:#0f172a;color:#e2e8f0;padding:10px 12px;border-radius:8px;font-size:12.5px;margin:0 0 8px}
.pg-caja{background:var(--card-bg,#fff);color:var(--text-color,inherit);border:1px solid rgba(100,116,139,.3);border-radius:12px;padding:16px}
.pg-fila{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.pg-btn{min-height:42px;padding:8px 16px;border-radius:8px;border:1px solid #2563eb;background:#2563eb;color:#fff;font-weight:600;cursor:pointer;text-decoration:none;display:inline-flex;align-items:center;gap:6px}
.pg-btn.sec{background:transparent;color:#2563eb}
.pg-btn:disabled{opacity:.5;cursor:default}
.pg input[type=password]{flex:1 1 220px;min-height:42px;padding:8px 12px;border:2px solid #94a3b8;border-radius:8px;font-size:16px;background:#fff;color:#0f172a}
.pg-mig{border:1px solid rgba(100,116,139,.3);border-radius:8px;padding:10px 12px;margin-bottom:8px;overflow-wrap:anywhere}
.pg-aviso{padding:10px 12px;border-radius:8px;border:1px solid #f59e0b;background:rgba(245,158,11,.12);margin-bottom:8px;overflow-wrap:anywhere}
.pg-mal{border-color:#dc2626;background:rgba(220,38,38,.1)}
.pg-bien{border-color:#16a34a;background:rgba(22,163,74,.1)}`;

export default function Panel({ abierto, children }: { abierto: boolean; children: ReactNode }) {
  return (
    <div className="pg">
      <style>{CSS}</style>
      <h1>Guía del programador</h1>
      {abierto ? <Dentro>{children}</Dentro> : <Candado />}
    </div>
  );
}

function Candado() {
  const router = useRouter();
  const [clave, setClave] = useState("");
  const [error, setError] = useState("");
  const [ocupado, setOcupado] = useState(false);

  async function entrar(e: SubmitEvent) {
    e.preventDefault();
    setOcupado(true);
    setError("");
    try {
      const r = await fetch("/api/programador/entrar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ clave }) });
      const d = await r.json();
      if (d.success) router.refresh();
      else setError(d.message);
    } catch {
      setError("No hay conexión con el servidor.");
    }
    setOcupado(false);
  }

  return (
    <form className="pg-caja" onSubmit={entrar}>
      <h2>Zona solo para el programador</h2>
      <p>Escribe tu clave de programador (no es la contraseña del sistema).</p>
      {error && <div className="pg-aviso pg-mal" role="alert">{error}</div>}
      <div className="pg-fila">
        <input type="password" value={clave} onChange={(e) => setClave(e.target.value)} autoComplete="off" aria-label="Clave de programador" required />
        <button className="pg-btn" disabled={ocupado}>{ocupado ? "Revisando…" : "Entrar"}</button>
      </div>
    </form>
  );
}

function Dentro({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [estado, setEstado] = useState<Estado | null>(null);
  const [error, setError] = useState("");
  const [confirmando, setConfirmando] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [resultados, setResultados] = useState<Resultado[] | null>(null);

  const cargar = useCallback(async () => {
    try {
      const d = await (await fetch("/api/programador/migraciones", { cache: "no-store" })).json();
      if (d.success) setEstado(d);
      else if (d.codigo === "SIN_PASE") router.refresh();
      else setError(d.message);
    } catch {
      setError("No hay conexión con el servidor.");
    }
  }, [router]);

  useEffect(() => { void cargar(); }, [cargar]);

  async function aplicar() {
    if (!estado) return;
    setOcupado(true);
    setError("");
    setResultados(null);
    try {
      const r = await fetch("/api/programador/migraciones", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ confirmar: true, ids: estado.pendientes.map((p) => p.id) }) });
      const d = await r.json();
      if (d.resultados) setResultados(d.resultados);
      else if (d.codigo === "SIN_PASE") router.refresh();
      else setError(d.message);
    } catch {
      setError("Se cortó la conexión. Revisa la lista antes de volver a aplicar.");
    }
    setConfirmando(false);
    await cargar();
    setOcupado(false);
  }

  async function salir() {
    await fetch("/api/programador/entrar", { method: "DELETE" });
    router.refresh();
  }

  const n = estado?.pendientes.length ?? 0;
  return (
    <>
      <div className="pg-fila">
        <a className="pg-btn" href="https://console.neon.tech" target="_blank" rel="noopener noreferrer">Abrir panel de Neon</a>
        <button className="pg-btn sec" onClick={salir}>Cerrar zona del programador</button>
      </div>

      <section className="pg-caja">
        <h2>Migraciones de la base de datos</h2>
        {error && <div className="pg-aviso pg-mal" role="alert">{error}</div>}
        {resultados?.map((r) => (
          <div key={r.id} className={`pg-aviso ${r.ok ? "pg-bien" : "pg-mal"}`} role="status">
            <b>{r.id}:</b> {r.ok ? "aplicada correctamente." : `no se aplicó. ${r.mensaje}`}
          </div>
        ))}
        {!estado ? <p>{error ? "" : "Consultando…"}</p> : (
          <>
            <p>Base de datos conectada: <b>{estado.base}</b></p>
            {n === 0 && <div className="pg-aviso pg-bien">Todo al día: no hay migraciones pendientes.</div>}
            {estado.pendientes.map((m) => (
              <div key={m.id} className="pg-mig">
                <b>{m.nombre}</b><br /><small>{m.id} — pendiente</small>
                {m.rechazo && <div className="pg-aviso pg-mal">No se puede aplicar: {m.rechazo}.</div>}
                <details><summary>Ver las órdenes SQL</summary><pre>{m.sentencias.join(";\n\n")}</pre></details>
              </div>
            ))}
            {n > 0 && !confirmando && (
              <button className="pg-btn" onClick={() => setConfirmando(true)} disabled={estado.pendientes.some((m) => m.rechazo)}>
                Aplicar {n} {n === 1 ? "migración pendiente" : "migraciones pendientes"}
              </button>
            )}
            {n > 0 && confirmando && (
              <div className="pg-aviso" role="alertdialog" aria-label="Confirmar migraciones">
                <p>Se van a aplicar <b>{n}</b> {n === 1 ? "cambio" : "cambios"} en la base <b>{estado.base}</b>. ¿Continuar?</p>
                <div className="pg-fila">
                  <button className="pg-btn" onClick={aplicar} disabled={ocupado}>{ocupado ? "Aplicando…" : "Sí, aplicar"}</button>
                  <button className="pg-btn sec" onClick={() => setConfirmando(false)} disabled={ocupado}>Cancelar</button>
                </div>
              </div>
            )}
            {estado.aplicadas.length > 0 && (
              <details style={{ marginTop: 10 }}>
                <summary>Ya aplicadas ({estado.aplicadas.length})</summary>
                <ul>{estado.aplicadas.map((m) => <li key={m.id}>{m.nombre} <small>({m.id}, {m.fecha})</small></li>)}</ul>
              </details>
            )}
          </>
        )}
      </section>
      {children}
    </>
  );
}
