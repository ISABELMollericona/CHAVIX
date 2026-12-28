"use client";
import { useCallback, useEffect, useState } from "react";
import type { Conexion, UsuarioEnLinea } from "@/lib/nucleo/presencia";

const hace = (s: number) => (s < 60 ? "hace instantes" : s < 3600 ? `hace ${Math.floor(s / 60)} min` : `hace ${Math.floor(s / 3600)} h`);
const estado = (c: Conexion) => (c.inactivoHace >= 180 ? { cls: "inactivo", txt: `Inactivo ${hace(c.inactivoHace)}` } : c.oculto ? { cls: "inactivo", txt: "En otra ventana" } : { cls: "activo", txt: "Activo" });

const CSS = `.ul-wrap{max-width:1180px;margin:0 auto;padding:16px 12px 40px;color:#1f2937}
.ul-top{display:flex;flex-wrap:wrap;gap:14px;align-items:center;justify-content:space-between;margin-bottom:18px;padding:18px 22px;border-radius:18px;background:linear-gradient(120deg,var(--primary-hover,#0f766e),var(--primary,#14b8a6));color:#fff;box-shadow:0 10px 24px rgba(15,23,42,.16)}
.ul-titulo{display:flex;align-items:center;gap:14px}.ul-icono{display:grid;place-items:center;width:46px;height:46px;border-radius:14px;background:rgba(255,255,255,.18);font-size:20px}
.ul-top h3{margin:0;font-size:1.3rem;color:#fff}.ul-top p{margin:2px 0 0;font-size:12.5px;opacity:.85}
.ul-cifras{display:flex;gap:10px}.ul-cifra{min-width:96px;padding:8px 14px;border-radius:12px;background:rgba(255,255,255,.16);text-align:center;font-size:11.5px}.ul-cifra b{display:block;font-size:22px;line-height:1.2}
.ul-lista{display:grid;gap:14px;grid-template-columns:repeat(auto-fill,minmax(min(100%,350px),1fr))}
.ul-card{background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:16px;box-shadow:0 4px 14px rgba(15,23,42,.06);border-top:4px solid #22c55e}
.ul-card.inactivo{border-top-color:#f59e0b}
.ul-quien{display:flex;align-items:center;gap:12px}.ul-avatar{position:relative;flex:none;display:grid;place-items:center;width:46px;height:46px;border-radius:50%;background:#f1f5f9;color:var(--primary-hover,#0f766e);font-weight:800;font-size:16px}
.ul-avatar::after{content:"";position:absolute;right:0;bottom:0;width:13px;height:13px;border:2px solid #fff;border-radius:50%;background:#22c55e}.ul-card.inactivo .ul-avatar::after{background:#f59e0b}
.ul-nombre{flex:1;min-width:0;font-size:15px;font-weight:700;overflow-wrap:anywhere}.ul-sub{display:block;font-size:12px;font-weight:400;color:#64748b}
.ul-est{flex:none;padding:4px 10px;border-radius:999px;font-weight:700;font-size:11.5px;background:#dcfce7;color:#166534}.ul-card.inactivo .ul-est{background:#fef3c7;color:#92400e}
.ul-ahora{margin:14px 0;padding:11px 13px;border-radius:12px;background:#f8fafc;font-weight:700;font-size:14px}
.ul-dato{display:flex;gap:11px;align-items:flex-start;margin-top:10px;font-size:13px}.ul-dato i{width:18px;margin-top:3px;text-align:center;color:var(--primary,#0d9488)}.ul-dato>div{min-width:0;overflow-wrap:anywhere}
.ul-vacio{padding:40px;text-align:center;color:#64748b;background:#fff;border:1px dashed #cbd5e1;border-radius:16px}.ul-err{margin-bottom:12px;padding:10px 14px;border-radius:10px;background:#fdecea;color:#922b21;font-size:13px}`;

const iniciales = (nombre: string) => nombre.trim().split(/\s+/).slice(0, 2).map((p) => p[0]).join("").toUpperCase();

export default function Panel({ yo }: { yo: number }) {
  const [usuarios, setUsuarios] = useState<UsuarioEnLinea[] | null>(null);
  const [error, setError] = useState("");

  const cargar = useCallback(async () => {
    try {
      const r = await fetch("/api/presencia", { cache: "no-store" });
      const j = await r.json();
      if (!r.ok || !j.success) throw new Error(j.message || j.error || `Error ${r.status}`);
      setUsuarios(j.usuarios); setError("");
    } catch (e) { setError("No se pudo actualizar la lista: " + (e as Error).message); }
  }, []);

  useEffect(() => {
    const inicio = setTimeout(cargar, 800); // deja llegar el latido propio
    const reloj = setInterval(cargar, 10_000);
    return () => { clearTimeout(inicio); clearInterval(reloj); };
  }, [cargar]);

  const filas = (usuarios ?? []).flatMap((u) => u.conexiones.map((c, i) => ({ u, c, i, e: estado(c) })));
  const activos = filas.filter((f) => f.e.cls === "activo").length;

  return (
    <div className="ul-wrap">
      <style>{CSS}</style>
      <div className="ul-top">
        <div className="ul-titulo">
          <span className="ul-icono"><i className="fas fa-signal" aria-hidden="true" /></span>
          <div><h3>Usuarios en línea</h3><p>Quién está conectado y qué está haciendo. Se actualiza solo.</p></div>
        </div>
        <div className="ul-cifras">
          <div className="ul-cifra"><b>{usuarios ? usuarios.length : "…"}</b>Conectados</div>
          <div className="ul-cifra"><b>{usuarios ? activos : "…"}</b>Equipos activos</div>
        </div>
      </div>
      {error && <div className="ul-err">{error}</div>}
      {usuarios && usuarios.length === 0 && <div className="ul-vacio">No hay usuarios conectados.</div>}
      {!usuarios && !error && <div className="ul-vacio">Cargando…</div>}
      <div className="ul-lista">
        {filas.map(({ u, c, i, e }) => (
          <article key={`${u.id}-${i}`} className={`ul-card ${e.cls}`}>
            <div className="ul-quien">
              <span className="ul-avatar" aria-hidden="true">{iniciales(u.nombre)}</span>
              <div className="ul-nombre">{u.nombre}{u.id === yo && " (usted)"}<span className="ul-sub">{u.rol ?? "Sin rol"}</span></div>
              <span className="ul-est">{e.txt}</span>
            </div>
            <div className="ul-ahora">{c.pantalla}{c.detalle && <span className="ul-sub">{c.detalle}</span>}<span className="ul-sub">Actualizado {hace(c.vistoHace)}</span></div>
            <div className="ul-dato">
              <i className={`fas ${c.origen === "movil" ? "fa-mobile-alt" : "fa-desktop"}`} aria-hidden="true" />
              <div>{c.origen === "movil" ? "Celular (app)" : "Web"}<span className="ul-sub">{[c.navegador, c.ip].filter(Boolean).join(" · ")}</span></div>
            </div>
            {i === 0 && u.ultima && (
              <div className="ul-dato">
                <i className="fas fa-history" aria-hidden="true" />
                <div>{u.ultima.accion.replace(/_/g, " ")}<span className="ul-sub">Última operación · {u.ultima.modulo} · {hace(u.ultima.hace)}</span></div>
              </div>
            )}
          </article>
        ))}
      </div>
    </div>
  );
}
