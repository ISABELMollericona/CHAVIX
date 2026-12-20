"use client";
import { useEffect, useRef } from "react";
import { reescribirHrefs, RUTAS } from "@/lib/nucleo/rutas";

const CSS = [
  "https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css",
  "https://cdn.jsdelivr.net/npm/bootstrap@5.3.2/dist/css/bootstrap.min.css",
  "https://bossanova.uk/jspreadsheet/v4/jexcel.css",
  "https://jsuites.net/v4/jsuites.css",
  "/styles/jspreadsheet-isfarma.css",
];
const JS = [
  "https://bossanova.uk/jspreadsheet/v4/jexcel.js",
  "https://jsuites.net/v4/jsuites.js",
  "/js/jspreadsheet-helper.js",
  "https://code.jquery.com/jquery-3.6.0.min.js",
  "https://cdn.jsdelivr.net/npm/bootstrap@5.3.2/dist/js/bootstrap.bundle.min.js",
  "https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js",
  "/legacy/globals.js",
];

const cargados = new Map<string, Promise<void>>();
function cargarJs(src: string) {
  let p = cargados.get(src);
  if (!p) {
    p = new Promise<void>((ok) => {
      const s = document.createElement("script");
      s.src = src; s.async = false; s.onload = () => ok(); s.onerror = () => ok();
      document.head.appendChild(s);
    });
    cargados.set(src, p);
  }
  return p;
}
function cargarCss(href: string) {
  if (document.querySelector(`link[href="${href}"]`)) return;
  const l = document.createElement("link");
  l.rel = "stylesheet"; l.href = href; document.head.appendChild(l);
}

/**
 * Monta una vista migrada del original (HTML + CSS + JS de la plantilla Blade, ver scripts/convertir-vistas.mjs).
 * Mantiene vista y comportamiento idénticos; los datos salen de /api/reportes/*.
 */
export default function LegacyView({ vista, nombre = "Usuario", empresa = "CHAVIX", extraJs = [] as string[] }: { vista: string; nombre?: string; empresa?: string; extraJs?: string[] }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let vivo = true;
    const host = ref.current!;
    (async () => {
      CSS.forEach(cargarCss);
      for (const s of [...JS, ...extraJs]) await cargarJs(s);
      let html = await fetch(`/legacy/${vista}.html`).then((r) => r.text());
      if (!vivo) return;
      const d = new Date(), pad = (n: number) => String(n).padStart(2, "0");
      const hoy = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
      html = reescribirHrefs(html).replace(/(window\.location\.href\s*=\s*|location\.href\s*=\s*)'(\/modulo\/[^']+)'/g, (m, a, h) => a + "'" + (RUTAS[h] ?? h) + "'").replaceAll("__HOY__", hoy).replaceAll("__PRIMER_DIA__", hoy.slice(0, 8) + "01").replaceAll("__ANIO__", String(d.getFullYear()))
        .replaceAll("__NOMBRE__", nombre).replaceAll("__EMPRESA__", empresa);
      const tpl = document.createElement("template");
      tpl.innerHTML = html;
      const scripts = [...tpl.content.querySelectorAll("script")].map((s) => ({ src: s.getAttribute("src"), text: s.textContent ?? "" }));
      tpl.content.querySelectorAll("script").forEach((s) => s.remove());
      host.innerHTML = "";
      host.appendChild(tpl.content);
      // Los scripts originales esperan DOMContentLoaded, que ya ocurrió: se ejecutan de inmediato.
      const orig = document.addEventListener.bind(document);
      document.addEventListener = ((t: string, fn: EventListenerOrEventListenerObject, o?: boolean | AddEventListenerOptions) => {
        if (t === "DOMContentLoaded") setTimeout(() => (typeof fn === "function" ? fn(new Event(t)) : fn.handleEvent(new Event(t))), 0);
        else orig(t, fn, o);
      }) as typeof document.addEventListener;
      try {
        for (const sc of scripts) {
          if (!vivo) break;
          if (sc.src) await cargarJs(sc.src);
          else { const el = document.createElement("script"); el.textContent = sc.text; host.appendChild(el); }
        }
      } finally { setTimeout(() => { document.addEventListener = orig as typeof document.addEventListener; }, 50); }
    })();
    return () => { vivo = false; host.innerHTML = ""; };
  }, [vista, nombre, empresa, extraJs]);

  return <div ref={ref} style={{ width: "100%", height: "100%" }} />;
}
