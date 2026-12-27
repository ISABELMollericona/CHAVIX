"use client";
import { useEffect } from "react";
import { usePathname } from "next/navigation";

const CADA_MS = 20_000;

/** Título del modal o formulario abierto. Nunca se envía lo que el usuario escribe. */
function modalAbierto(): string | null {
  const candidatos = document.querySelectorAll<HTMLElement>('.modal.show, [role="dialog"], [class*="modal" i], [id*="modal" i]');
  for (const el of candidatos) {
    const r = el.getBoundingClientRect();
    if (r.width < 200 || r.height < 100 || r.right <= 0 || r.bottom <= 0 || r.left >= innerWidth || r.top >= innerHeight) continue;
    if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    const t = el.querySelector<HTMLElement>(".modal-title, h1, h2, h3, h4, h5")?.innerText?.replace(/\s+/g, " ").trim();
    if (t) return t.slice(0, 100);
  }
  return null;
}

/** Informa al servidor en qué pantalla está el usuario (ver Seguridad → Usuarios en línea). */
export default function Presencia() {
  const ruta = usePathname();
  useEffect(() => {
    const pestana = Math.random().toString(36).slice(2, 12);
    let ultimaInteraccion = Date.now();
    let ultimaTecla = 0;
    let parado = false;
    const tocar = () => { ultimaInteraccion = Date.now(); };
    const teclear = (e: KeyboardEvent) => {
      tocar();
      if ((e.target as HTMLElement | null)?.matches?.("input, textarea, [contenteditable=true]")) ultimaTecla = Date.now();
    };

    async function latido() {
      if (parado) return;
      const modal = modalAbierto();
      const escribiendo = Date.now() - ultimaTecla < 30_000;
      const detalle = modal ? (escribiendo ? "Llenando: " : "Viendo: ") + modal : escribiendo ? "Escribiendo en un formulario" : null;
      try {
        const r = await fetch("/api/presencia", {
          method: "POST", headers: { "Content-Type": "application/json" }, keepalive: true,
          body: JSON.stringify({ ruta, pestana, detalle, oculto: document.hidden, inactivo: Math.round((Date.now() - ultimaInteraccion) / 1000) }),
        });
        if (r.status === 401) parado = true;
      } catch { /* sin conexión: se reintenta en el siguiente latido */ }
    }

    const eventos = ["pointerdown", "pointermove", "wheel", "touchstart"] as const;
    eventos.forEach((n) => window.addEventListener(n, tocar, { passive: true }));
    window.addEventListener("keydown", teclear, true);
    document.addEventListener("visibilitychange", latido);
    void latido();
    const reloj = setInterval(latido, CADA_MS);
    return () => {
      parado = true;
      clearInterval(reloj);
      eventos.forEach((n) => window.removeEventListener(n, tocar));
      window.removeEventListener("keydown", teclear, true);
      document.removeEventListener("visibilitychange", latido);
    };
  }, [ruta]);
  return null;
}
