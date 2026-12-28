"use client";

import { useEffect } from "react";

// Al tocar una celda se ilumina toda su fila, para no perder de vista el producto al mirar a los lados.
// Los :not(#…) dan prioridad sobre los estilos propios de cada pantalla (ej. el catálogo de Facturación).
const CSS = `table tbody tr[data-fila-activa]:not(#_):not(#__) > td:nth-child(n),
.jexcel > tbody > tr[data-fila-activa]:not(#_):not(#__) > td:nth-child(n) { background: color-mix(in srgb, var(--primary, #5fb5b5) 24%, #fff) !important; color: #0f172a !important; }
table tbody tr[data-fila-activa] > td { box-shadow: inset 0 2px 0 var(--primary, #5fb5b5), inset 0 -2px 0 var(--primary, #5fb5b5); }`;

export function FilaActiva() {
  useEffect(() => {
    function marcar(event: Event) {
      const target = event.target as HTMLElement | null;
      if (!target?.closest) return;
      // Con las flechas del teclado la selección se mueve sin clic: se sigue a la celda resaltada.
      const celda = event.type === "keyup"
        ? target.closest("td") ?? document.querySelector(".jexcel tbody td.highlight-selected")
        : target.closest("td");
      const fila = celda?.closest("tbody > tr");
      if (!fila) return;
      fila.closest("table")?.querySelectorAll("tr[data-fila-activa]").forEach((otra) => otra.removeAttribute("data-fila-activa"));
      fila.setAttribute("data-fila-activa", "");
    }
    // Después de que la tabla haya actualizado su propia selección.
    const despues = (event: Event) => { window.setTimeout(() => marcar(event), 0); };
    document.addEventListener("click", despues, true);
    document.addEventListener("keyup", despues, true);
    return () => {
      document.removeEventListener("click", despues, true);
      document.removeEventListener("keyup", despues, true);
    };
  }, []);

  // En cantidades enteras no se puede escribir coma, punto ni signo (antes 2,5 se guardaba como 2 sin avisar).
  useEffect(() => {
    function soloEnteros(event: Event) {
      const input = event.target;
      if (!(input instanceof HTMLInputElement) || input.type !== "number") return;
      const entero = input.step === "1" || (input.step === "" && input.min === "1");
      if (entero && /[.,eE+-]/.test((event as InputEvent).data ?? "")) event.preventDefault();
    }
    document.addEventListener("beforeinput", soloEnteros, true);
    return () => document.removeEventListener("beforeinput", soloEnteros, true);
  }, []);

  return <style>{CSS}</style>;
}
