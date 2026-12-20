"use client";
import { useEffect, useState } from "react";

type U = { id: number; nombre: string; email: string; rol_nombre: string };
type J = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

export default function PermisosDashboard() {
  const [usuarios, setUsuarios] = useState<U[]>([]);
  const [uid, setUid] = useState("");
  const [modulo, setModulo] = useState("");
  const [accion, setAccion] = useState("ver");
  const [salida, setSalida] = useState<J | null>(null);
  const [titulo, setTitulo] = useState("");
  const [cargando, setCargando] = useState(false);

  useEffect(() => { fetch("/api/test-permisos/usuarios").then((r) => r.json()).then(setUsuarios).catch(() => {}); }, []);

  async function llamar(t: string, url: string, body?: J) {
    setCargando(true); setTitulo(t);
    try {
      const r = await fetch(url, body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : undefined);
      setSalida(await r.json());
    } catch { setSalida({ error: "Error de red" }); }
    setCargando(false);
  }
  const g = salida?.resultados_globales;
  return (
    <div className="tp-wrap" style={{ padding: 20, fontFamily: "system-ui" }}>
      <style>{`@media screen and (max-width:1023.98px){.tp-wrap{padding:14px !important}.tp-wrap pre{max-width:100%}}@media screen and (max-width:767.98px){.tp-wrap{padding:10px !important}.tp-wrap h1{font-size:18px !important}.tp-wrap button,.tp-wrap select,.tp-wrap input{min-height:40px;font-size:16px;flex:1 1 100%}}`}</style>
      <h1 style={{ fontSize: 22, fontWeight: 700 }}><i className="fa-solid fa-flask" aria-hidden="true" /> Pruebas de Permisos</h1>
      <p style={{ color: "#64748b", marginBottom: 14 }}>Diagnóstico del esquema roles / módulos / acciones (solo con RUTAS_DIAGNOSTICO activo).</p>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 14 }}>
        <button onClick={() => llamar("Pruebas exhaustivas", "/api/test-permisos/ejecutar", {})} disabled={cargando}>Ejecutar pruebas exhaustivas</button>
        <button onClick={() => llamar("Reporte por rol", "/api/test-permisos/reporte-permisos")} disabled={cargando}>Reporte de permisos por rol</button>
        <select value={uid} onChange={(e) => setUid(e.target.value)}>
          <option value="">— Usuario —</option>
          {usuarios.map((u) => <option key={u.id} value={u.id}>{u.nombre} ({u.rol_nombre})</option>)}
        </select>
        <button disabled={!uid || cargando} onClick={() => llamar("Pruebas del usuario", `/api/test-permisos/usuario/${uid}`)}>Pruebas del usuario</button>
        <button disabled={!uid || cargando} onClick={() => llamar("Test de seguridad", "/api/test-permisos/test-seguridad", { usuario_id: Number(uid) })}>Test de seguridad</button>
        <input placeholder="slug del módulo" value={modulo} onChange={(e) => setModulo(e.target.value)} />
        <select value={accion} onChange={(e) => setAccion(e.target.value)}>{["ver", "crear", "editar", "eliminar"].map((a) => <option key={a}>{a}</option>)}</select>
        <button disabled={!uid || !modulo || cargando} onClick={() => llamar("Simular acceso", "/api/test-permisos/simular-acceso", { usuario_id: Number(uid), modulo, accion })}>Simular acceso</button>
      </div>
      {cargando && <p>Ejecutando…</p>}
      {g && <p style={{ fontWeight: 600 }}>Correctas: {g.correctas} · Incorrectas: {g.incorrectas} · Éxito: {g.porcentaje_exito}%</p>}
      {salida && (
        <details open>
          <summary style={{ cursor: "pointer", fontWeight: 600 }}>{titulo}</summary>
          <pre style={{ background: "#0f172a", color: "#e2e8f0", padding: 12, borderRadius: 8, maxHeight: "60vh", overflow: "auto", fontSize: 12 }}>
            {JSON.stringify(salida.detalles_completos ? { ...salida, detalles_completos: `(${salida.detalles_completos.length} filas; ${salida.detalles_completos.filter((x: J) => !x.es_correcto).length} incorrectas)`, matriz_roles: undefined } : salida, null, 2)}
          </pre>
        </details>
      )}
    </div>
  );
}
