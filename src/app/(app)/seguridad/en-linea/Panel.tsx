"use client";
import { useCallback, useEffect, useState } from "react";
import type { Conexion, UsuarioEnLinea } from "@/lib/nucleo/presencia";

const hace = (s: number) => (s < 60 ? "hace instantes" : s < 3600 ? `hace ${Math.floor(s / 60)} min` : `hace ${Math.floor(s / 3600)} h`);
const estado = (c: Conexion) => (c.inactivoHace >= 180 ? { cls: "inactivo", txt: `Inactivo ${hace(c.inactivoHace)}` } : c.oculto ? { cls: "inactivo", txt: "En otra ventana" } : { cls: "activo", txt: "Activo" });

const CSS = `.ul-wrap{max-width:1180px;margin:0 auto;padding:8px 6px 40px}.ul-top{display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between;margin-bottom:12px}
.ul-top h3{margin:0;font-size:1.25rem}.ul-chip{display:inline-block;padding:3px 10px;border-radius:12px;font-size:12px;font-weight:700;background:#e6f7ec;color:#1a7a3f}
.ul-card{background:#fff;border:1px solid #d9e0ea;border-radius:10px;overflow-x:auto;color:#1f2937}
.ul-tbl{width:100%;min-width:760px;border-collapse:collapse;font-size:13px}.ul-tbl th{background:#f3f6fa;text-align:left;padding:8px 10px;border-bottom:1px solid #d9e0ea}
.ul-tbl td{padding:8px 10px;border-bottom:1px solid #eef1f5;vertical-align:top}.ul-sub{font-size:11.5px;color:#6b7686}
.ul-est{display:inline-flex;align-items:center;gap:6px;font-weight:700;font-size:12px;white-space:nowrap}.ul-est::before{content:"";width:9px;height:9px;border-radius:50%;background:#f59e0b}
.ul-est.activo::before{background:#22c55e}.ul-vacio{padding:28px;text-align:center;color:#6b7686}.ul-err{margin-bottom:10px;padding:8px 12px;border-radius:6px;background:#fdecea;color:#922b21;font-size:13px}`;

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

  return (
    <div className="ul-wrap">
      <style>{CSS}</style>
      <div className="ul-top">
        <h3><i className="fas fa-signal" aria-hidden="true" /> Usuarios en línea</h3>
        <span className="ul-chip">{usuarios ? `${usuarios.length} conectado${usuarios.length === 1 ? "" : "s"}` : "Cargando…"}</span>
      </div>
      {error && <div className="ul-err">{error}</div>}
      <div className="ul-card">
        {usuarios && usuarios.length === 0 ? <div className="ul-vacio">No hay usuarios conectados.</div> : (
          <table className="ul-tbl">
            <thead><tr><th>Usuario</th><th>Estado</th><th>Qué está haciendo</th><th>Equipo</th><th>Última operación registrada</th></tr></thead>
            <tbody>
              {(usuarios ?? []).flatMap((u) => u.conexiones.map((c, i) => {
                const e = estado(c);
                return (
                  <tr key={`${u.id}-${i}`}>
                    <td><b>{u.nombre}</b>{u.id === yo && <span className="ul-sub"> (usted)</span>}<div className="ul-sub">{u.rol ?? "Sin rol"}</div></td>
                    <td><span className={`ul-est ${e.cls}`}>{e.txt}</span></td>
                    <td><b>{c.pantalla}</b>{c.detalle && <div>{c.detalle}</div>}<div className="ul-sub">Actualizado {hace(c.vistoHace)}</div></td>
                    <td>{c.origen === "movil" ? "Celular (app)" : "Web"}<div className="ul-sub">{[c.navegador, c.ip].filter(Boolean).join(" · ")}</div></td>
                    <td>{i === 0 && u.ultima ? <>{u.ultima.accion.replace(/_/g, " ")}<div className="ul-sub">{u.ultima.modulo} · {hace(u.ultima.hace)}</div></> : <span className="ul-sub">—</span>}</td>
                  </tr>
                );
              }))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
