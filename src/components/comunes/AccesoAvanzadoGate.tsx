"use client";
import { useEffect, useState, type ReactNode } from "react";

// Port de admin/acceso_avanzado.blade.php + middleware `acceso.avanzado`: muestra la verificación por código
// hasta que haya acceso vigente; entonces renderiza los hijos.
const CSS = `.aa-wrap{max-width:460px;margin:60px auto;padding:22px;background:#fff;border:1px solid #d9e0ea;border-radius:12px;box-shadow:0 4px 18px rgba(15,35,60,.08)}
.aa-wrap h3{margin:0 0 6px}.aa-sub{font-size:13px;color:#64748b;margin-bottom:14px}
.aa-btn{padding:9px 16px;border:none;border-radius:8px;font-weight:700;font-size:13px;cursor:pointer;color:#fff;background:#1a5fa8}.aa-btn:disabled{opacity:.55;cursor:not-allowed}
.aa-cod{width:100%;padding:10px;font-size:26px;letter-spacing:10px;text-align:center;border:1px solid #cfd6df;border-radius:8px;margin:10px 0}
.aa-msg{margin-top:10px;padding:8px 12px;border-radius:6px;font-size:13px}.aa-msg.ok{background:#e6f7ec;color:#1a7a3f}.aa-msg.err{background:#fdecea;color:#922b21}.aa-msg.info{background:#eaf3ff;color:#1d4f86}
@media screen and (max-width:767.98px){.aa-wrap{margin:16px 12px;padding:16px;max-width:none}.aa-cod{font-size:22px;letter-spacing:6px}}`;

async function post(url: string, body?: unknown) {
  try {
    const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: body ? JSON.stringify(body) : undefined });
    return { status: r.status, ...(await r.json().catch(() => ({}))) } as { success?: boolean; message?: string; status: number };
  } catch { return { status: 0, success: false, message: "No se pudo comunicar con el servidor." }; }
}

export default function AccesoAvanzadoGate({ children }: { children: ReactNode }) {
  const [estado, setEstado] = useState<{ activo: boolean; destino: string } | null>(null);
  const [codigo, setCodigo] = useState("");
  const [enviado, setEnviado] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ t: string; tipo: "ok" | "err" | "info" } | null>(null);

  useEffect(() => { fetch("/api/acceso-avanzado/estado").then((r) => r.json()).then((j) => setEstado({ activo: !!j.activo, destino: j.destino ?? "" })).catch(() => setEstado({ activo: false, destino: "" })); }, []);
  if (!estado) return null;
  if (estado.activo) return <>{children}</>;

  async function enviar() {
    setBusy(true); setMsg({ t: "Enviando el código…", tipo: "info" });
    const r = await post("/api/acceso-avanzado/solicitar");
    setMsg({ t: r.message || "Error", tipo: r.success ? "ok" : "err" });
    if (r.success) setEnviado(true);
    setTimeout(() => setBusy(false), r.success ? 60000 : 4000);
  }
  async function validar() {
    const c = codigo.replace(/\D/g, "");
    if (c.length !== 6) { setMsg({ t: "Escriba los 6 dígitos del código.", tipo: "err" }); return; }
    setBusy(true);
    const r = await post("/api/acceso-avanzado/verificar", { codigo: c });
    setMsg({ t: r.message || "Error", tipo: r.success ? "ok" : "err" });
    if (r.success) setTimeout(() => location.reload(), 600); else setBusy(false);
  }
  return (
    <div className="aa-wrap"><style>{CSS}</style><meta name="robots" content="noindex,nofollow" />
      <h3>Verificación requerida</h3>
      <div className="aa-sub">Esta zona es avanzada. Pida un código: se envía a <strong>{estado.destino}</strong>. Al validarlo, el acceso dura 2 horas.</div>
      <button className="aa-btn" disabled={busy && !enviado ? true : busy} onClick={enviar}>{enviado ? "Reenviar código" : "Enviar código al correo"}</button>
      <input className="aa-cod" inputMode="numeric" maxLength={6} autoComplete="one-time-code" placeholder="••••••" disabled={!enviado} value={codigo}
        onChange={(e) => setCodigo(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") validar(); }} />
      <button className="aa-btn" disabled={!enviado} onClick={validar}>Validar código</button>
      {msg && <div className={`aa-msg ${msg.tipo}`}>{msg.t}</div>}
    </div>
  );
}
