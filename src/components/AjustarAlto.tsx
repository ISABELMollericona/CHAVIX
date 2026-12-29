"use client";

import { useEffect } from "react";

// En el .exe y en la APK la pantalla no debe desplazarse entera (el título se metía bajo la barra
// superior): se mide cuánto sobra y se achica la tabla, que es la única que se desplaza.
// Si la pantalla no tiene tabla, o ni así entra, se desplaza como siempre.
// `data-ajustar` marca un bloque que se desplaza entero (lista de Pedido sugerido, texto del Resumen diario).

const MINIMO = 140;

export function AjustarAlto() {
  useEffect(() => {
    const contenido = document.querySelector<HTMLElement>(".CHAVIX-content");
    if (!contenido) return;
    // Por cada propiedad tocada: [valor propio, prioridad, valor puesto aquí], para devolver el original.
    const tocados = new Map<HTMLElement, Map<string, [string, string, string]>>();
    let espera = 0;
    let imprimiendo = false;

    const poner = (el: HTMLElement, propiedad: string, valor: string) => {
      let previas = tocados.get(el);
      if (!previas) tocados.set(el, (previas = new Map()));
      const [antes, prioridad] = previas.get(propiedad) ?? [el.style.getPropertyValue(propiedad), el.style.getPropertyPriority(propiedad)];
      el.style.setProperty(propiedad, valor, "important");
      previas.set(propiedad, [antes, prioridad, el.style.getPropertyValue(propiedad)]);
    };

    const soltar = () => {
      for (const [el, previas] of tocados) {
        for (const [propiedad, [antes, prioridad, puesto]] of previas) {
          if (el.style.getPropertyValue(propiedad) !== puesto) continue; // la pantalla ya lo cambió
          if (antes) el.style.setProperty(propiedad, antes, prioridad);
          else el.style.removeProperty(propiedad);
        }
      }
      tocados.clear();
    };

    const sobra = () => contenido.scrollHeight - contenido.clientHeight;

    // Tablas visibles de la pantalla (no las de una ventana emergente).
    const tablas = () =>
      [...contenido.querySelectorAll("table")].filter((tabla) => {
        for (let el: HTMLElement | null = tabla; el && el !== contenido; el = el.parentElement) {
          if (getComputedStyle(el).position === "fixed") return false;
        }
        return tabla.offsetHeight > 0;
      });

    // El bloque que envuelve a la tabla y puede desplazarse por dentro.
    const cajaDe = (tabla: HTMLElement) => {
      const marcada = tabla.closest<HTMLElement>("[data-ajustar]");
      if (marcada) return marcada;
      for (let el = tabla.parentElement; el && el !== contenido; el = el.parentElement) {
        const estilo = getComputedStyle(el);
        if (/auto|scroll/.test(estilo.overflowY + estilo.overflowX)) return el;
      }
      return null;
    };

    const achicar = () => {
      const marcadas = [...contenido.querySelectorAll<HTMLElement>("[data-ajustar]")];
      const cajas = [...new Set([...tablas().map(cajaDe), ...marcadas])].filter((el): el is HTMLElement => el !== null);
      // Los altos fijos alrededor de la tabla (mínimos de la pantalla, alto de la hoja) impiden achicarla.
      for (const caja of cajas) {
        for (let el: HTMLElement | null = caja; el && el !== contenido; el = el.parentElement) {
          if (parseFloat(getComputedStyle(el).minHeight) > 0) poner(el, "min-height", "0");
          if (el !== caja && el.style.height.endsWith("px")) poner(el, "height", "auto");
        }
      }
      const probadas = new Set<HTMLElement>();
      for (let vuelta = 0; vuelta < 4; vuelta++) {
        const demas = sobra();
        if (demas <= 1) break;
        const caja = cajas
          .filter((el) => !probadas.has(el) && el.offsetHeight > MINIMO)
          .sort((a, b) => b.offsetHeight - a.offsetHeight)[0];
        if (!caja) break;
        probadas.add(caja);
        const alto = caja.offsetHeight - demas;
        // Una tabla chica dentro de un formulario largo no se aplasta si igual va a haber desplazamiento.
        if (alto < MINIMO && caja.offsetHeight < window.innerHeight * 0.45) continue;
        poner(caja, "max-height", `${Math.max(MINIMO, alto)}px`);
        poner(caja, "overflow-y", "auto");
      }
    };

    const ajustar = () => {
      espera = 0;
      if (imprimiendo) return;
      const posiciones = [...tocados.keys()].map((el) => [el, el.scrollTop, el.scrollLeft] as const);
      soltar();
      if (sobra() > 1) {
        achicar();
        // Si ni así entra, mejor dejar la pantalla como estaba que además apretar la tabla.
        if (sobra() > 1) soltar();
      }
      for (const [el, arriba, izquierda] of posiciones) {
        el.scrollTop = arriba;
        el.scrollLeft = izquierda;
      }
      cambios.takeRecords(); // los cambios de estilo propios no vuelven a disparar el ajuste
    };

    const programar = () => {
      if (!espera) espera = window.setTimeout(ajustar, 150);
    };
    const antesDeImprimir = () => {
      imprimiendo = true;
      soltar();
    };
    const despuesDeImprimir = () => {
      imprimiendo = false;
      programar();
    };

    const cambios = new MutationObserver(programar);
    cambios.observe(contenido, { childList: true, subtree: true, attributes: true, attributeFilter: ["style", "class", "hidden", "open"] });
    window.addEventListener("resize", programar);
    window.addEventListener("beforeprint", antesDeImprimir);
    window.addEventListener("afterprint", despuesDeImprimir);
    programar();

    return () => {
      window.clearTimeout(espera);
      cambios.disconnect();
      window.removeEventListener("resize", programar);
      window.removeEventListener("beforeprint", antesDeImprimir);
      window.removeEventListener("afterprint", despuesDeImprimir);
      soltar();
    };
  }, []);

  return null;
}
