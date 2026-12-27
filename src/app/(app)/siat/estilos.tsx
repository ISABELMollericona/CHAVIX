import React from "react";

/** Apariencia de las pantallas SIAT: la de las vistas Blade, con las variables del tema de la app. */
const CSS = `
.st-wrap{padding:16px;display:flex;flex-direction:column;gap:12px;box-sizing:border-box;max-width:100%;min-height:100%;color:var(--text-primary)}
.st-head{background:linear-gradient(135deg,#1a2836 0%,var(--primary-dark) 100%);color:#fff;padding:14px 20px;border-radius:10px;display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between;box-shadow:var(--shadow-sm)}
.st-head h2{margin:0;font-size:var(--font-size-lg);font-weight:700;color:#fff;display:flex;align-items:center;gap:8px}
.st-head small{display:block;opacity:.85;font-size:var(--font-size-xs);text-transform:none;overflow-wrap:anywhere}
.st-acciones,.st-barra{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.st-btn{display:inline-flex;align-items:center;justify-content:center;gap:7px;border:1px solid transparent;border-radius:8px;padding:8px 16px;font-weight:700;font-size:var(--font-size-base);cursor:pointer;background:var(--primary);color:#fff;text-transform:uppercase;letter-spacing:.2px;transition:filter .15s,background .15s;white-space:nowrap}
.st-btn:hover:not(:disabled){filter:brightness(.92);color:#fff}
.st-btn:disabled{opacity:.5;cursor:not-allowed}
.st-btn.chico{padding:4px 11px;font-size:var(--font-size-xs);border-radius:6px}
.st-btn.claro{background:var(--bg-card);color:var(--text-secondary);border-color:var(--border-color)}
.st-btn.claro:hover:not(:disabled){color:var(--primary-dark);border-color:var(--primary);filter:none}
.st-head .st-btn{background:rgba(255,255,255,.14);border-color:rgba(255,255,255,.35)}
.st-head .st-btn:hover:not(:disabled){background:rgba(255,255,255,.26);filter:none}
.st-btn.ambar{background:var(--warning)}
.st-btn.rojo{background:var(--danger)}
.st-btn.gris{background:#64748b}
.st-tab{display:inline-flex;align-items:center;gap:7px;border:1.5px solid var(--border-color);background:var(--bg-card);color:var(--text-secondary);border-radius:8px;padding:6px 14px;font-size:var(--font-size-sm);font-weight:600;cursor:pointer;text-transform:uppercase}
.st-tab:hover{border-color:var(--primary);color:var(--primary-dark)}
.st-tab.on{background:var(--primary-light);border-color:var(--primary);color:var(--primary-dark);font-weight:700}
.st-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px}
.st-stat{background:var(--bg-card);border:1.5px solid var(--border-color);border-radius:10px;padding:10px 14px;box-shadow:var(--shadow-sm);text-align:center}
.st-stat b{display:block;font-size:26px;font-weight:800;line-height:1.15;color:var(--primary-dark)}
.st-stat span{font-size:10px;text-transform:uppercase;letter-spacing:.5px;color:var(--text-secondary)}
.st-card{background:var(--bg-card);border:1px solid var(--border-color);border-radius:10px;padding:14px 16px;box-shadow:var(--shadow-sm);font-size:var(--font-size-base)}
.st-card h6{margin:0 0 8px;font-size:var(--font-size-base);font-weight:700;color:var(--primary-dark);display:flex;align-items:center;gap:7px;text-transform:uppercase}
.st-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:10px}
.st-msg{background:var(--primary-ultra-light);border:1px solid var(--primary-light);color:var(--text-primary);border-radius:8px;padding:9px 14px;font-size:var(--font-size-sm);font-weight:600}
.st-msg.err{background:#fee2e2;border-color:#fecaca;color:#991b1b}
.st-campo{border:1px solid var(--border-color);border-radius:8px;padding:7px 10px;font-size:var(--font-size-base);background:var(--bg-card);color:var(--text-primary);outline:none;max-width:100%}
.st-campo:focus{border-color:var(--primary);box-shadow:0 0 0 2px var(--primary-light)}
.st-badge{display:inline-block;font-size:10px;font-weight:700;padding:3px 9px;border-radius:20px;background:#fef3c7;color:#92400e;text-transform:uppercase;white-space:nowrap}
.st-badge.ok{background:#dcfce7;color:#166534}.st-badge.mal{background:#fee2e2;color:#991b1b}.st-badge.info{background:#dbeafe;color:#1e40af}
.st-enlace{color:var(--primary-dark);font-weight:600;font-size:var(--font-size-sm);text-decoration:none}
@media screen and (max-width:767.98px){.st-wrap{padding:10px}.st-btn,.st-tab{min-height:40px}.st-campo{font-size:16px}.st-barra>*{flex:1 1 auto}}
@media screen and (max-width:767.98px){.st-fichas thead{display:none}.st-fichas,.st-fichas tbody,.st-fichas tr,.st-fichas td{display:block;width:100%}.st-fichas tr{border-bottom:2px solid var(--border-color);padding:6px 0}.st-fichas td{border:0}.st-fichas td:empty{display:none}.st-fichas td[data-t]::before{content:attr(data-t) ": ";font-weight:700}.st-fichas td .st-campo{width:100%!important;min-height:40px}}
@media screen and (max-width:767.98px){.st-wrap .jx-tabla td .st-campo{min-height:40px;box-sizing:border-box;border:1px solid var(--border-color);padding:6px 8px;width:150px!important}.st-wrap .jx-tabla td .st-btn.chico{min-height:40px;min-width:44px}}
@media screen and (max-width:767.98px){[role=dialog] button,[role=dialog] input,[role=dialog] select,[role=dialog] summary{min-height:40px!important;font-size:16px}[role=dialog] button[aria-label=Cerrar]{min-width:40px}[role=dialog]{max-height:94dvh!important;box-sizing:border-box;-webkit-overflow-scrolling:touch}[role=dialog] pre{max-width:100%;overflow:auto}}
`;
export const EstilosSiat = () => <style href="chavix-siat" precedence="chavix">{CSS}</style>;

export const Icono = ({ i }: { i: string }) => <i className={`fa-solid fa-${i}`} aria-hidden="true" />;

export function Cabecera({ icono, titulo, sub, children }: { icono: string; titulo: string; sub?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="st-head">
      <div><h2><Icono i={icono} />{titulo}</h2>{sub && <small>{sub}</small>}</div>
      {children && <div className="st-acciones">{children}</div>}
    </div>
  );
}
export const Stats = ({ lista }: { lista: [string, React.ReactNode][] }) => (
  <div className="st-stats">{lista.map(([t, v]) => <div key={t} className="st-stat"><b>{v}</b><span>{t}</span></div>)}</div>
);
export function Card({ t, icono, children }: { t: string; icono?: string; children: React.ReactNode }) {
  return <div className="st-card"><h6>{icono && <Icono i={icono} />}{t}</h6>{children}</div>;
}
/** Etiqueta de color para un estado SIAT. */
export function Estado({ v }: { v: unknown }) {
  const e = String(v ?? "").toUpperCase();
  if (!e) return <>—</>;
  const c = /RECHAZ|ERROR|ANULAD|OBSERVAD/.test(e) ? "mal" : /VALIDAD|ACEPTAD|ENVIAD|COMPLETAD|EMITIDA|REGISTRAD|CONFIRMAD/.test(e) ? "ok" : /PAQUETE|FINALIZAD/.test(e) ? "info" : "";
  return <span className={`st-badge ${c}`}>{e}</span>;
}
