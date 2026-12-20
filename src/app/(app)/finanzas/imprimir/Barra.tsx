"use client";
export function BarraSuperior({ titulo }: { titulo: string }) {
  return (
    <div className="no-print win-head"><span><i className="fa-solid fa-file-lines" /> {titulo}</span><button type="button" className="win-x" aria-label="Cerrar" onClick={volver}>&times;</button></div>
  );
}
function volver() {
  if (window.self !== window.top) { try { window.parent.postMessage({ chavix: "cerrar-vista" }, "*"); } catch {} return; }
  if (window.opener) { window.close(); return; }
  if (history.length > 1) { history.back(); return; }
  location.href = "/";
}
export function BarraInferior() {
  return (
    <div className="no-print win-foot">
      <button type="button" className="btn-print" onClick={() => window.print()}><i className="fa-solid fa-print" /> Imprimir</button>
      <button type="button" className="btn-back" onClick={volver}><i className="fa-solid fa-xmark" /> Cerrar</button>
    </div>
  );
}
