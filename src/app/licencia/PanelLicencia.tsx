"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";

type Estado = { valid: boolean; estado: string; message: string; vence_en?: string | null; codigo?: string; pideCliente?: boolean };

const CSS = `
body{margin:0}
.lic{min-height:100dvh;display:flex;align-items:center;justify-content:center;padding:16px;box-sizing:border-box;font-family:Inter,system-ui,sans-serif;background:linear-gradient(140deg,#061528 0%,#0a2647 25%,#144272 50%,#0d6e8a 75%,#0a4f5c 100%)}
.lic *{box-sizing:border-box}
.lic-caja{width:100%;max-width:380px;background:#fff;color:#1e293b;border-radius:16px;padding:28px 24px;box-shadow:0 20px 60px rgba(0,0,0,.35);text-align:center}
.lic-marca{margin:0 0 4px;font-size:24px;font-weight:800;letter-spacing:1px;color:#0a2647}
.lic-sub{margin:0 0 18px;font-size:14px;color:#64748b}
.lic-estado{margin:0 0 16px;padding:12px;border-radius:8px;font-size:14px;background:#fffbeb;color:#78350f}
.lic-estado.ok{background:#ecfdf5;color:#065f46}
.lic input{width:100%;margin-bottom:10px;padding:12px;border:1px solid #cbd5e1;border-radius:8px;font-size:16px;background:#fff;color:#0f172a}
.lic input:focus{outline:2px solid #06b6d4;border-color:#0d6e8a}
.lic button{width:100%;padding:12px;margin-bottom:10px;border-radius:8px;font:600 14px Inter,system-ui,sans-serif;cursor:pointer;border:1px solid #cbd5e1;background:#fff;color:#0a2647}
.lic button.principal{border-color:#0d6e8a;background:#0d6e8a;color:#fff}
.lic button:disabled{opacity:.6;cursor:default}
.lic-codigo{margin:8px 0 0;font-size:12px;color:#94a3b8}
`;

export default function PanelLicencia() {
  const [info, setInfo] = useState<Estado | null>(null);
  const [ocupado, setOcupado] = useState(true);
  const [nombre, setNombre] = useState("");
  const [cliente, setCliente] = useState("");

  const enviar = useCallback(async (accion: "estado" | "solicitar", extra: { nombre?: string; cliente?: string } = {}) => {
    setOcupado(true);
    try {
      const r = await fetch("/api/licencia", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ accion, ...extra }) });
      const j = (await r.json()) as Estado;
      if (!r.ok) throw new Error(j.message);
      setInfo(j);
      if (j.valid) window.location.replace("/");
    } catch {
      setInfo((a) => ({ ...a, valid: false, estado: "sin_respuesta", message: "No hay conexión con el sistema. Intente de nuevo." }));
    } finally {
      setOcupado(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => enviar("estado"), 0);
    return () => clearTimeout(t);
  }, [enviar]);

  function solicitar(e: FormEvent) {
    e.preventDefault();
    enviar("solicitar", { nombre, cliente });
  }

  return (
    <main className="lic">
      <style>{CSS}</style>
      <div className="lic-caja">
        <h1 className="lic-marca">CHAVIX</h1>
        <p className="lic-sub">Licencia de este equipo</p>

        <p role="status" className={info?.valid ? "lic-estado ok" : "lic-estado"}>{info?.message ?? "Comprobando…"}</p>

        {info?.estado === "sin_solicitud" && (
          <form onSubmit={solicitar}>
            {info.pideCliente && (
              <input required maxLength={120} placeholder="Nombre de su negocio" aria-label="Nombre de su negocio" value={cliente} onChange={(e) => setCliente(e.target.value)} />
            )}
            <input required maxLength={120} placeholder="Nombre de este equipo (ej. Caja 1)" aria-label="Nombre de este equipo" value={nombre} onChange={(e) => setNombre(e.target.value)} />
            <button className="principal" disabled={ocupado}>Solicitar licencia</button>
          </form>
        )}

        <button type="button" disabled={ocupado} onClick={() => enviar("estado")}>{ocupado ? "Comprobando…" : "Comprobar"}</button>

        {info?.codigo && <p className="lic-codigo">Código del equipo: {info.codigo}</p>}
      </div>
    </main>
  );
}
