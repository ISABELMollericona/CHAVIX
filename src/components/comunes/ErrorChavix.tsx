"use client";
import { useEffect, useRef } from "react";

// Port de resources/views/errors/chavix.blade.php (y 401..5xx, que solo la incluían).
const TEXTOS: Record<number, [string, string, string]> = {
  401: ["Sesión no iniciada", "Debes iniciar sesión para continuar.", "fa-key"],
  402: ["Pago requerido", "Esta sección no está disponible.", "fa-credit-card"],
  403: ["Acceso denegado", "No tienes permiso para acceder a esta sección.", "fa-lock"],
  404: ["Página no encontrada", "La página que buscas no existe o fue movida.", "fa-compass"],
  405: ["Acción no permitida", "La acción solicitada no está permitida en esta página.", "fa-ban"],
  419: ["La sesión expiró", "Tu sesión expiró por inactividad. Vuelve atrás y recarga la página, o inicia sesión nuevamente.", "fa-stopwatch"],
  429: ["Demasiadas solicitudes", "Se hicieron demasiadas solicitudes en poco tiempo. Espera un momento e inténtalo de nuevo.", "fa-hourglass-half"],
  500: ["Error del servidor", "Ocurrió un error inesperado. Vuelve atrás e inténtalo nuevamente.", "fa-triangle-exclamation"],
  503: ["Servicio no disponible", "El sistema no está disponible en este momento. Inténtalo en unos minutos.", "fa-screwdriver-wrench"],
};

const CSS = `
.chx-err *{margin:0;padding:0;box-sizing:border-box}
.chx-err{min-height:100vh;font-family:'Inter',system-ui,-apple-system,'Segoe UI',sans-serif;background:#eef2f5;color:#1f2d3a;display:flex;flex-direction:column}
.chx-err .err-main{flex:1;display:flex;align-items:center;justify-content:center;padding:24px 16px}
.chx-err .err-card{background:#fff;border-radius:16px;box-shadow:0 10px 30px rgba(26,40,54,.12);padding:40px 36px;max-width:480px;width:100%;text-align:center}
.chx-err .err-icon{width:76px;height:76px;margin:0 auto 18px;border-radius:50%;background:#e6f4f3;display:flex;align-items:center;justify-content:center;font-size:36px;color:#4aa8a2}
.chx-err .err-code{font-size:13px;font-weight:700;letter-spacing:2px;color:#4aa8a2;margin-bottom:6px}
.chx-err h1{font-size:22px;font-weight:700;margin-bottom:10px}
.chx-err p{font-size:14px;line-height:1.6;color:#5b6b7a;margin-bottom:26px}
.chx-err .err-actions{display:flex;gap:10px;justify-content:center;flex-wrap:wrap}
.chx-err .err-btn{display:inline-flex;align-items:center;gap:8px;padding:11px 20px;border-radius:8px;font-size:14px;font-weight:600;font-family:inherit;cursor:pointer;border:none;text-decoration:none;transition:background .15s}
.chx-err .err-btn-primary{background:#4aa8a2;color:#fff}.chx-err .err-btn-primary:hover{background:#3b8f8a}
.chx-err .err-btn-secondary{background:#e9eef2;color:#1f2d3a}.chx-err .err-btn-secondary:hover{background:#dce3e9}
.chx-err .err-hint{margin-top:18px;font-size:12px;color:#94a3b0}
@media (max-width:480px){.chx-err .err-card{padding:28px 20px}.chx-err .err-actions{flex-direction:column}.chx-err .err-btn{justify-content:center}}`;

// `dentro`: la tarjeta va en el área de contenido del sistema, con el menú lateral a la vista.
export default function ErrorChavix({ codigo = 500, mensaje, onReintentar, dentro }: { codigo?: number; mensaje?: string; onReintentar?: () => void; dentro?: boolean }) {
  const [titulo, msgBase, icono] = TEXTOS[codigo] ??
    (codigo >= 500 ? TEXTOS[500] : ["No se pudo completar la solicitud", "Vuelve atrás e inténtalo nuevamente.", "fa-triangle-exclamation"]);
  const texto = codigo === 403 && mensaje ? mensaje : msgBase;
  const urlInicio = "/modulo/inicio";
  const respaldo = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const volver = () => {
      if (window.history.length > 1) {
        window.history.back();
        respaldo.current = setTimeout(() => { window.location.href = urlInicio; }, 1500);
      } else window.location.href = urlInicio;
    };
    (window as unknown as { __chxVolver: () => void }).__chxVolver = volver;
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape" || (e.altKey && e.key === "ArrowLeft")) { e.preventDefault(); volver(); }
    };
    const antes = () => { if (respaldo.current) clearTimeout(respaldo.current); };
    document.addEventListener("keydown", key);
    window.addEventListener("beforeunload", antes);
    return () => { document.removeEventListener("keydown", key); window.removeEventListener("beforeunload", antes); antes(); };
  }, []);

  return (
    <div className="chx-err" style={dentro ? { minHeight: "70vh", background: "transparent" } : undefined}>
      <title>{`CHAVIX — ${codigo} ${titulo}`}</title>
      <style>{CSS}</style>
      <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css" precedence="default" />
      <main className="err-main">
        <div className="err-card">
          <div className="err-icon"><i className={`fa-solid ${icono}`} aria-hidden="true" /></div>
          <div className="err-code">ERROR {codigo}</div>
          <h1>{titulo}</h1>
          <p>{texto}</p>
          <div className="err-actions">
            <button type="button" className="err-btn err-btn-secondary" onClick={() => (window as unknown as { __chxVolver: () => void }).__chxVolver()}>
              <i className="fa-solid fa-arrow-left" aria-hidden="true" /> Volver atrás
            </button>
            {onReintentar && <button type="button" className="err-btn err-btn-secondary" onClick={onReintentar}>Reintentar</button>}
            {codigo === 401 || codigo === 419
              ? <a href="/login" className="err-btn err-btn-primary">Iniciar sesión</a>
              : <a href={urlInicio} className="err-btn err-btn-primary">Ir al inicio</a>}
          </div>
          <div className="err-hint">También puedes pulsar Esc o Alt + <i className="fa-solid fa-arrow-left" aria-label="flecha izquierda" role="img" /> para volver.</div>
        </div>
      </main>
    </div>
  );
}
