"use client";
// Carga ordenada de scripts del layout original (jQuery, Bootstrap, helpers) y de cada vista migrada.

export type ScriptDef = { src?: string; code?: string };

let shellPromise: Promise<void> | null = null;
const cargados = new Set<string>();

function ejecutar(def: ScriptDef): Promise<void> {
  return new Promise((resolve) => {
    const s = document.createElement("script");
    if (def.src) {
      s.src = def.src; s.async = false;
      s.onload = () => resolve();
      s.onerror = () => { console.warn("No se pudo cargar", def.src); resolve(); };
      document.body.appendChild(s);
    } else {
      s.textContent = def.code ?? "";
      try { document.body.appendChild(s); } catch (e) { console.error(e); }
      resolve();
    }
  });
}

/**
 * Ejecuta los scripts en orden. Las vistas Blade originales se cargaban antes de DOMContentLoaded; aquí el DOM ya está
 * listo, así que los manejadores de 'DOMContentLoaded'/'load' registrados durante la ejecución se disparan de inmediato.
 */
export async function correr(defs: ScriptDef[]) {
  const pendientes: (() => void)[] = [];
  const addDoc = document.addEventListener.bind(document);
  const addWin = window.addEventListener.bind(window);
  const parche = (orig: typeof addDoc, objetivo: EventTarget) =>
    ((tipo: string, fn: EventListenerOrEventListenerObject, op?: boolean | AddEventListenerOptions) => {
      if (tipo === "DOMContentLoaded" || tipo === "load") {
        pendientes.push(() => { try { typeof fn === "function" ? fn.call(objetivo, new Event(tipo)) : fn.handleEvent(new Event(tipo)); } catch (e) { console.error(e); } });
        return;
      }
      orig(tipo, fn, op);
    }) as typeof addDoc;
  document.addEventListener = parche(addDoc, document);
  window.addEventListener = parche(addWin as typeof addDoc, window) as typeof window.addEventListener;
  try {
    for (const d of defs) {
      await ejecutar(d);
      while (pendientes.length) pendientes.shift()!();
    }
  } finally {
    document.addEventListener = addDoc;
    window.addEventListener = addWin;
  }
}

const LIBS: ScriptDef[] = [
  { src: "https://bossanova.uk/jspreadsheet/v4/jexcel.js" },
  { src: "https://jsuites.net/v4/jsuites.js" },
  { src: "/js/jspreadsheet-helper.js" },
  { src: "/js/contextMenuProductos.js" },
  { src: "https://code.jquery.com/jquery-3.6.0.min.js" },
  { src: "https://cdn.jsdelivr.net/npm/bootstrap@5.3.2/dist/js/bootstrap.bundle.min.js" },
  { src: "https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js" },
  { src: "/js/chavix-shell.js" },
  { src: "/js/chavix-header.js" },
  { src: "/js/chavix-exportar.js" },
  { src: "/js/chavix-aside.js" },
  { src: "/js/chavix-aside-toggle.js" },
  { src: "/js/chavix-fixes.js" },
];

export function iniciarShell(): Promise<void> {
  if (!shellPromise) shellPromise = correr(LIBS);
  return shellPromise;
}

export async function iniciarVista(clave: string, defs: ScriptDef[], esperarShell: boolean) {
  if (cargados.has(clave)) return;
  cargados.add(clave);
  if (esperarShell) {
    // el shell arranca en un efecto hermano anterior; si aún no lo hizo, lo lanzamos aquí
    await iniciarShell();
  }
  await correr(defs);
}
