"use client";
import { useEffect, useState } from "react";

// Port de test/permisos-dashboard.blade.php: mismas cuatro pestañas y tablas.
// "Crear usuarios de prueba" no se porta: la ruta está retirada también en Laravel (contraseña fija).

type U = { id: number; nombre: string; rol_nombre: string };
type J = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const PESTANAS = [["pruebas", "Pruebas Aleatorias"], ["usuario", "Por Usuario"], ["seguridad", "Test de Seguridad"], ["reporte", "Reporte Detallado"]] as const;
const ACCIONES = ["ver", "crear", "editar", "eliminar"];

const CSS = `
.tp-wrap{padding:20px;background:var(--bg-body);height:100%;overflow:auto}
.tp-header{margin-bottom:30px;text-align:center}.tp-header h1{font-size:28px;color:var(--primary);margin-bottom:5px}.tp-header p{color:var(--text-secondary);font-size:14px}
.tp-controls{display:flex;gap:10px;margin-bottom:30px;flex-wrap:wrap}
.tp-btn{padding:10px 20px;background:linear-gradient(135deg,var(--primary) 0%,var(--primary-dark) 100%);color:#fff;border:none;border-radius:8px;cursor:pointer;font-weight:600;font-size:13px}
.tp-btn.sec{background:var(--bg-white);color:var(--primary);border:2px solid var(--primary)}.tp-btn:disabled{opacity:.55;cursor:not-allowed}
.tp-tabs{display:flex;gap:10px;border-bottom:2px solid var(--border-color);margin-bottom:20px;flex-wrap:wrap}
.tp-tab{padding:12px 16px;background:none;border:none;cursor:pointer;color:var(--text-secondary);font-weight:600;border-bottom:3px solid transparent}
.tp-tab.active{color:var(--primary);border-bottom-color:var(--primary)}
.tp-section{background:var(--bg-white);padding:20px;border-radius:12px;box-shadow:var(--shadow-md)}.tp-section h2{color:var(--primary);margin-bottom:15px;font-size:18px}
.tp-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:15px;margin-bottom:20px}
.tp-stat{padding:15px;border-radius:8px;text-align:center;color:#fff}.tp-stat b{display:block;font-size:28px;margin-bottom:5px}.tp-stat span{font-size:12px}
.tp-stat.total{background:linear-gradient(135deg,#3b82f6,#2563eb)}.tp-stat.ok{background:linear-gradient(135deg,#10b981,#059669)}.tp-stat.mal{background:linear-gradient(135deg,#ef4444,#dc2626)}
.tp-tabla{overflow-x:auto;border-radius:8px;border:1px solid var(--border-color);margin-bottom:15px}
.tp-tabla table{width:100%;border-collapse:collapse;font-size:13px}.tp-tabla thead{background:var(--primary-ultra-light)}
.tp-tabla th{padding:12px;text-align:left;color:var(--primary);border-bottom:2px solid var(--primary)}.tp-tabla td{padding:12px;border-bottom:1px solid var(--border-light)}
.tp-ok{background:#d1fae5;color:#065f46;padding:4px 8px;border-radius:4px;font-weight:600;font-size:11px}
.tp-mal{background:#fee2e2;color:#7f1d1d;padding:4px 8px;border-radius:4px;font-weight:600;font-size:11px}
.tp-chip{background:#f0f0f0;color:#333;padding:2px 6px;border-radius:3px;font-size:11px}
.tp-bloque{background:var(--primary-ultra-light);padding:15px;border-radius:8px;margin-bottom:15px}.tp-bloque h3{color:var(--primary);margin-top:0;font-size:16px}
.tp-rejilla{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px;font-size:12px}
.tp-wrap select,.tp-wrap input{padding:10px;border-radius:6px;border:1px solid var(--border-color)}
.tp-form{display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-bottom:15px}
@media(max-width:767.98px){.tp-wrap{padding:10px}.tp-header h1{font-size:20px}.tp-stats{grid-template-columns:1fr}
.tp-controls,.tp-tabs,.tp-form{flex-direction:column;align-items:stretch}.tp-wrap button,.tp-wrap select,.tp-wrap input{min-height:40px;font-size:16px}}
`;

const Si = ({ ok, children }: { ok: boolean; children: React.ReactNode }) => <span className={ok ? "tp-ok" : "tp-mal"}>{children}</span>;
const Icono = ({ n }: { n: string }) => <i className={`fa-solid fa-${n}`} aria-hidden="true" />;

function Resumen({ titulo, columna, filas }: { titulo: string; columna: "modulo" | "rol"; filas: J[] }) {
  return (
    <div className="tp-bloque">
      <h3>{titulo}</h3>
      <div className="tp-tabla"><table>
        <thead><tr><th>{columna === "modulo" ? "Módulo" : "Rol"}</th><th>Total Pruebas</th><th>Correctas</th><th>Éxito</th></tr></thead>
        <tbody>{filas.map((f) => (
          <tr key={f[columna]}>
            <td><strong>{f[columna]}</strong></td><td>{f.total}</td><td>{f.correctos}</td>
            <td style={{ color: f.porcentaje >= 75 ? "#10b981" : f.porcentaje >= 50 ? "#f59e0b" : "#ef4444", fontWeight: 700 }}>{f.porcentaje}%</td>
          </tr>
        ))}</tbody>
      </table></div>
    </div>
  );
}

export default function PermisosDashboard() {
  const [tab, setTab] = useState<(typeof PESTANAS)[number][0]>("pruebas");
  const [usuarios, setUsuarios] = useState<U[]>([]);
  const [pruebas, setPruebas] = useState<J | null>(null);
  const [ejecutando, setEjecutando] = useState(false);
  const [uid, setUid] = useState("");
  const [porUsuario, setPorUsuario] = useState<J | null>(null);
  const [uidSeg, setUidSeg] = useState("");
  const [seguridad, setSeguridad] = useState<J | null>(null);
  const [reporte, setReporte] = useState<J[] | null>(null);
  const [modulo, setModulo] = useState("");
  const [accion, setAccion] = useState("ver");
  const [simulacion, setSimulacion] = useState("");

  useEffect(() => { fetch("/api/test-permisos/usuarios").then((r) => r.json()).then(setUsuarios).catch((e) => console.error("Error cargando usuarios:", e)); }, []);

  async function pedir(url: string, body?: J) {
    try {
      const r = await fetch(url, body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : undefined);
      const d = await r.json();
      if (!r.ok) throw new Error(d.message ?? d.error ?? `Error ${r.status}`);
      return d;
    } catch (e) {
      alert("Error: " + (e as Error).message);
      return null;
    }
  }

  async function ejecutar() {
    setTab("pruebas"); setEjecutando(true);
    const d = await pedir("/api/test-permisos/ejecutar", {});
    if (d) setPruebas(d);
    setEjecutando(false);
  }
  async function verReporte() {
    setTab("reporte");
    const d = await pedir("/api/test-permisos/reporte-permisos");
    if (d) setReporte(d);
  }
  async function probarUsuario() {
    if (!uid) return alert("Selecciona un usuario");
    setPorUsuario(await pedir(`/api/test-permisos/usuario/${uid}`));
  }
  async function probarSeguridad() {
    if (!uidSeg) return alert("Selecciona un usuario");
    setSeguridad(await pedir("/api/test-permisos/test-seguridad", { usuario_id: Number(uidSeg) }));
  }
  async function simular() {
    if (!uid) return alert("Selecciona un usuario");
    const d = await pedir("/api/test-permisos/simular-acceso", { usuario_id: Number(uid), modulo, accion });
    setSimulacion(d ? `${d.mensaje}: ${d.usuario} (${d.rol}) · ${d.modulo}.${d.accion}` : "");
  }

  const opciones = <><option value="">-- Selecciona un usuario --</option>{usuarios.map((u) => <option key={u.id} value={u.id}>{u.nombre} ({u.rol_nombre})</option>)}</>;
  const g = pruebas?.resultados_globales;
  const detalles: J[] = pruebas?.detalles_completos ?? [];

  return (
    <div className="tp-wrap">
      <style>{CSS}</style>
      <div className="tp-header">
        <h1><Icono n="shield-halved" /> Dashboard de Pruebas de Permisos</h1>
        <p>Valida el acceso de usuarios a módulos y acciones</p>
      </div>

      <div className="tp-controls">
        <button className="tp-btn" onClick={ejecutar} disabled={ejecutando}>
          {ejecutando ? <><Icono n="spinner fa-spin" /> Ejecutando pruebas exhaustivas...</> : <><Icono n="play" /> Ejecutar Todas las Pruebas</>}
        </button>
        <button className="tp-btn sec" onClick={verReporte}><Icono n="file-lines" /> Ver Reporte de Permisos</button>
      </div>

      <div className="tp-tabs">
        {PESTANAS.map(([id, nombre]) => (
          <button key={id} className={`tp-tab${tab === id ? " active" : ""}`} onClick={() => (id === "reporte" ? verReporte() : setTab(id))}>{nombre}</button>
        ))}
      </div>

      {tab === "pruebas" && (
        <div className="tp-section">
          <h2>Pruebas Aleatorias</h2>
          <div className="tp-stats">
            <div className="tp-stat total"><b>{pruebas?.total_pruebas ?? 0}</b><span>Pruebas Totales</span></div>
            <div className="tp-stat ok"><b>{g?.correctas ?? 0}</b><span>Correctas <Icono n="circle-check" /></span></div>
            <div className="tp-stat mal"><b>{g?.incorrectas ?? 0}</b><span>Incorrectas <Icono n="circle-xmark" /></span></div>
          </div>
          {pruebas && (
            <>
              <div className="tp-bloque">
                <h3><Icono n="chart-column" /> Cobertura de Pruebas Exhaustivas</h3>
                <div className="tp-rejilla">
                  <div><strong>Usuarios Probados:</strong> {pruebas.total_usuarios}</div>
                  <div><strong>Roles Cubiertos:</strong> {pruebas.total_roles}</div>
                  <div><strong>Módulos Verificados:</strong> {pruebas.total_modulos}</div>
                  <div><strong>Acciones por Módulo:</strong> {pruebas.acciones_probadas.length}</div>
                  <div><strong>Tasa de Éxito:</strong> <span style={{ color: "#10b981", fontWeight: 700 }}>{g?.porcentaje_exito}%</span></div>
                </div>
              </div>
              <Resumen titulo="Resultados por Módulo" columna="modulo" filas={pruebas.resultados_por_modulo} />
              <Resumen titulo="Resultados por Rol" columna="rol" filas={pruebas.resultados_por_rol} />
            </>
          )}
          <div className="tp-tabla"><table>
            <thead><tr><th>Usuario</th><th>Rol</th><th>Módulo</th><th>Acción</th><th>Tiene Acceso</th><th>Validación</th><th>Hora</th></tr></thead>
            <tbody>
              {!pruebas && <tr><td colSpan={7} style={{ textAlign: "center", color: "var(--text-muted)" }}>Haz click en &quot;Ejecutar&quot; para comenzar las pruebas</td></tr>}
              {detalles.slice(0, 50).map((r) => (
                <tr key={`${r.usuario_id}-${r.modulo_id}-${r.accion}`}>
                  <td><strong>{r.usuario_nombre}</strong></td><td><span className="tp-chip">{r.rol_nombre}</span></td><td><strong>{r.modulo_nombre}</strong></td>
                  <td><span className="tp-chip">{r.accion}</span></td><td><Si ok={r.tiene_permiso_bool}>{r.tiene_permiso}</Si></td>
                  <td><Si ok={r.es_correcto}>{r.validacion}</Si></td><td style={{ fontSize: 11 }}>{r.timestamp}</td>
                </tr>
              ))}
              {detalles.length > 50 && <tr><td colSpan={7} style={{ textAlign: "center" }}><Icono n="circle-info" /> Mostrando primeros 50 de {detalles.length} resultados</td></tr>}
            </tbody>
          </table></div>
        </div>
      )}

      {tab === "usuario" && (
        <div className="tp-section">
          <h2>Pruebas por Usuario Específico</h2>
          <div className="tp-form">
            <label><strong>Seleccionar Usuario:</strong></label>
            <select value={uid} onChange={(e) => setUid(e.target.value)}>{opciones}</select>
            <button className="tp-btn" onClick={probarUsuario}>Probar Acceso</button>
          </div>
          <div className="tp-form">
            <input placeholder="slug del módulo" value={modulo} onChange={(e) => setModulo(e.target.value)} />
            <select value={accion} onChange={(e) => setAccion(e.target.value)}>{ACCIONES.map((a) => <option key={a}>{a}</option>)}</select>
            <button className="tp-btn sec" onClick={simular} disabled={!modulo}>Simular acceso</button>
            {simulacion && <strong>{simulacion}</strong>}
          </div>
          {porUsuario && (
            <div className="tp-bloque">
              <h3>{porUsuario.usuario.nombre} ({porUsuario.usuario.rol})</h3>
              <div className="tp-tabla"><table>
                <thead><tr><th>Módulo</th><th>Ver</th><th>Crear</th><th>Editar</th><th>Eliminar</th><th>Estado</th></tr></thead>
                <tbody>{porUsuario.resultados.map((r: J) => (
                  <tr key={r.slug}>
                    <td><strong>{r.modulo}</strong></td>
                    {ACCIONES.map((a) => <td key={a}><Si ok={r.permisos[a]}>{r.validaciones[a]}</Si></td>)}
                    <td><Si ok={r.tiene_acceso_total}>{r.tiene_acceso_total ? <>ACCESO COMPLETO <Icono n="circle-check" /></> : <>ACCESO PARCIAL <Icono n="triangle-exclamation" /></>}</Si></td>
                  </tr>
                ))}</tbody>
              </table></div>
            </div>
          )}
        </div>
      )}

      {tab === "seguridad" && (
        <div className="tp-section">
          <h2>Test de Seguridad - Acciones Críticas</h2>
          <p style={{ color: "var(--text-secondary)", marginBottom: 15 }}>Verifica que solo usuarios autorizados puedan realizar operaciones críticas</p>
          <div className="tp-form">
            <label><strong>Usuario a Probar:</strong></label>
            <select value={uidSeg} onChange={(e) => setUidSeg(e.target.value)}>{opciones}</select>
            <button className="tp-btn" onClick={probarSeguridad}>Ejecutar Test de Seguridad</button>
          </div>
          {seguridad && (
            <div className="tp-bloque">
              <h3>{seguridad.usuario} ({seguridad.rol}) - {seguridad.pruebas_criticas} pruebas</h3>
              <div className="tp-stats">
                <div className="tp-stat ok"><b>{seguridad.pasaron_seguridad}</b><span>Protegidas <Icono n="circle-check" /></span></div>
                <div className="tp-stat mal"><b>{seguridad.fallaron_seguridad}</b><span>En Riesgo <Icono n="triangle-exclamation" /></span></div>
              </div>
              <div className="tp-tabla"><table>
                <thead><tr><th>Acción Crítica</th><th>Módulo</th><th>Resultado</th><th>Estado</th></tr></thead>
                <tbody>{seguridad.resultados.map((r: J) => (
                  <tr key={r.prueba}><td>{r.prueba}</td><td>{r.modulo}</td><td><span className="tp-chip">{r.accion}</span></td><td><Si ok={!r.acceso_permitido}>{r.estado}</Si></td></tr>
                ))}</tbody>
              </table></div>
            </div>
          )}
        </div>
      )}

      {tab === "reporte" && (
        <div className="tp-section">
          <h2>Reporte Detallado de Permisos</h2>
          <p style={{ color: "var(--text-secondary)", marginBottom: 15 }}>Matriz completa de permisos por rol</p>
          {!reporte && <p><Icono n="spinner fa-spin" /> Cargando...</p>}
          {reporte?.map((rol) => (
            <div key={rol.rol} className="tp-bloque" style={{ borderLeft: "4px solid var(--primary)" }}>
              <h3>{rol.rol}</h3>
              <p style={{ fontSize: 12, color: "var(--text-secondary)" }}>{rol.descripcion}</p>
              <p style={{ fontWeight: 600, color: "var(--text-muted)" }}>Total permisos: {rol.total_permisos}</p>
              <div className="tp-rejilla">
                {Object.entries(rol.permisos_detallado as Record<string, Record<string, boolean>>).map(([nombre, permisos]) => (
                  <div key={nombre} style={{ padding: 8, background: "var(--bg-white)", borderRadius: 4 }}>
                    <strong><Icono n={Object.values(permisos).some(Boolean) ? "circle-check" : "circle-xmark"} /> {nombre}</strong>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
