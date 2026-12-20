"use client";
import { useEffect, type RefObject } from "react";

/**
 * Anchos de columna redimensionables guardados por usuario (GET/POST /api/column-resize/{tablaKey}).
 * Se engancha a un <table>: carga los anchos al montar y arrastra el borde derecho de cada <th>.
 */
export function useColumnResize(tablaKey: string, ref: RefObject<HTMLTableElement | null>, deps: unknown[] = []) {
  useEffect(() => {
    const tabla = ref.current;
    if (!tabla) return;
    const ths = Array.from(tabla.querySelectorAll<HTMLTableCellElement>("thead th"));
    const titulo = (th: HTMLElement) => (th.textContent ?? "").trim();
    let vivo = true;
    const limpiar: (() => void)[] = [];

    fetch(`/api/column-resize/${encodeURIComponent(tablaKey)}`).then((r) => r.json()).then((r) => {
      if (!vivo || !r?.ok) return;
      for (const { k, w } of r.data as { k: string; w: number }[]) {
        const th = ths.find((t) => titulo(t) === k);
        if (th) { th.style.width = th.style.minWidth = `${w}px`; }
      }
    }).catch(() => {});

    for (const th of ths) {
      if (!titulo(th)) continue;
      th.style.position = "relative";
      const asa = document.createElement("span");
      asa.style.cssText = "position:absolute;right:0;top:0;bottom:0;width:6px;cursor:col-resize;user-select:none";
      th.appendChild(asa);
      const down = (e: MouseEvent) => {
        e.preventDefault();
        const x0 = e.clientX, w0 = th.offsetWidth;
        const move = (m: MouseEvent) => { const w = Math.max(40, w0 + m.clientX - x0); th.style.width = th.style.minWidth = `${w}px`; };
        const up = () => {
          document.removeEventListener("mousemove", move); document.removeEventListener("mouseup", up);
          fetch(`/api/column-resize/${encodeURIComponent(tablaKey)}`, {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ columnas: [{ k: titulo(th), w: th.offsetWidth }] }),
          }).catch(() => {});
        };
        document.addEventListener("mousemove", move); document.addEventListener("mouseup", up);
      };
      asa.addEventListener("mousedown", down);
      limpiar.push(() => { asa.removeEventListener("mousedown", down); asa.remove(); });
    }
    return () => { vivo = false; limpiar.forEach((f) => f()); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tablaKey, ref, ...deps]);
}
