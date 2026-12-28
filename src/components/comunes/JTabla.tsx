"use client";
// Tabla jspreadsheet (jexcel v4) para React, vía window.CHAVIXTable (public/js/jspreadsheet-helper.js).
// Las celdas aceptan ReactNode: se convierten a HTML y los onClick se re-enlazan por delegación de eventos.
import React, { useEffect, useRef } from "react";
import BotonesExportar, { type Informe } from "./BotonesExportar";

/* eslint-disable @typescript-eslint/no-explicit-any */
export type JCol = { titulo: string; w?: number; align?: "left" | "center" | "right" };

const esc = (s: unknown) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const kebab = (k: string) => k.replace(/[A-Z]/g, (m) => "-" + m.toLowerCase());
const VOID = new Set(["input", "br", "img", "hr"]);

/** Texto plano de una celda (lo que se lee en pantalla), para exportar. */
export function textoDe(n: React.ReactNode): string {
  if (n === null || n === undefined || typeof n === "boolean") return "";
  if (typeof n === "string" || typeof n === "number") return String(n);
  if (Array.isArray(n)) return n.map(textoDe).join("");
  if (!React.isValidElement(n)) return "";
  const el = n as React.ReactElement<any>;
  if (typeof el.type === "function") {
    try { return textoDe((el.type as any)(el.props)); } catch { return ""; }
  }
  if (el.type === "br") return " ";
  return textoDe(el.props?.children);
}

/** Opciones de exportación de una tabla. `todas` trae todos los registros cuando la pantalla va por páginas o recorta textos. */
export type InformeTabla = {
  titulo: string; resumen?: Informe["resumen"]; soloExcel?: boolean; soloPdf?: boolean;
  todas?: () => React.ReactNode[][] | Promise<React.ReactNode[][]>;
};

/** Cabeceras y filas en texto, sin las columnas de botones. */
export function aInforme(titulo: string, titulos: string[], rows: React.ReactNode[][]) {
  const usar = titulos.map((t, i) => (t && !/^acciones$/i.test(t) ? i : -1)).filter((i) => i >= 0);
  return { titulo, cabeceras: usar.map((i) => titulos[i]), filas: rows.map((r) => usar.map((i) => textoDe(r[i]).replace(/^—$/, ""))) };
}

function aHtml(n: React.ReactNode, reg: (f: () => void) => number): string {
  if (n === null || n === undefined || typeof n === "boolean") return "";
  if (typeof n === "string" || typeof n === "number") return esc(n);
  if (Array.isArray(n)) return n.map((x) => aHtml(x, reg)).join("");
  if (!React.isValidElement(n)) return "";
  const el = n as React.ReactElement<any>;
  const p = el.props ?? {};
  if (el.type === React.Fragment) return aHtml(p.children, reg);
  if (typeof el.type === "function") {
    try { return aHtml((el.type as any)(p), reg); } catch { return ""; }
  }
  const tag = String(el.type);
  let attrs = "";
  if (p.className) attrs += ` class="${esc(p.className)}"`;
  if (p.style) attrs += ` style="${esc(Object.entries(p.style).map(([k, v]) => `${kebab(k)}:${typeof v === "number" && k !== "fontWeight" ? v + "px" : v}`).join(";"))}"`;
  if (p.title) attrs += ` title="${esc(p.title)}"`;
  if (p.href) attrs += ` href="${esc(p.href)}"`;
  if (p.target) attrs += ` target="${esc(p.target)}"`;
  if (typeof p.onClick === "function") { const h = p.onClick; attrs += ` data-jx-h="${reg(() => h({ stopPropagation() {}, preventDefault() {} }))}"`; }
  return VOID.has(tag) ? `<${tag}${attrs}>` : `<${tag}${attrs}>${aHtml(p.children, reg)}</${tag}>`;
}

export default function JTabla({ cols, rows, onRow, onDbl, buscar = false, clave, alto = 400, vacio = "SIN REGISTROS", informe }: {
  cols: JCol[]; rows: React.ReactNode[][]; onRow?: (i: number) => void; onDbl?: (i: number) => void;
  buscar?: boolean; clave?: string; alto?: number; vacio?: string; informe?: InformeTabla;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const cb = useRef({ onRow, onDbl });
  const handlers = useRef<Record<number, () => void>>({});

  // Convierte filas a HTML; la firma evita recrear la tabla en re-renders sin cambios.
  const hs: Record<number, () => void> = {};
  const reg = (f: () => void) => { const id = Object.keys(hs).length + 1; hs[id] = f; return id; };
  const data = rows.map((r, i) => [i, ...cols.map((_, j) => aHtml(r[j], reg))]);
  useEffect(() => { cb.current = { onRow, onDbl }; handlers.current = hs; });
  const firma = JSON.stringify([cols.map((c) => c.titulo), data]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let vivo = true, tries = 0, timer: ReturnType<typeof setTimeout>;
    const filaDe = (y: number) => { const inst = (el as any)._jspreadsheet; const v = inst?.getValueFromCoords?.(0, y); return v === undefined || v === null || v === "" ? -1 : Number(v); };
    const montar = () => {
      const T = (window as any).CHAVIXTable;
      if (!vivo) return;
      if (!T || !(window as any).jspreadsheet) { if (tries++ < 100) timer = setTimeout(montar, 100); return; }
      T.create(el, {
        data,
        columns: [{ type: "hidden", title: "#" }, ...cols.map((c) => ({ title: c.titulo.toUpperCase(), type: "html", width: c.w ?? 150, align: c.align ?? "left", readOnly: true }))],
        persistColumnWidthsKey: clave || undefined,
        tableHeight: alto + "px",
        search: false, // el buscador de la librería no se usa: cada pantalla pone el suyo
        emptyText: vacio,
        onSelection: (_i: unknown, _x1: number, y1: number) => { const i = filaDe(y1); if (i >= 0) cb.current.onRow?.(i); },
      });
    };
    montar();
    const click = (e: MouseEvent) => {
      const t = (e.target as HTMLElement).closest?.("[data-jx-h]") as HTMLElement | null;
      if (!t) return;
      e.stopPropagation();
      handlers.current[Number(t.dataset.jxH)]?.();
    };
    const dbl = (e: MouseEvent) => {
      const td = (e.target as HTMLElement).closest?.("tbody td[data-y]") as HTMLElement | null;
      if (!td) return;
      const i = filaDe(Number(td.dataset.y));
      if (i >= 0) cb.current.onDbl?.(i);
    };
    // La fila sobre la que se pulsa queda seleccionada siempre, aunque la hoja no emita onselection.
    const pulsar = (e: MouseEvent) => {
      const td = (e.target as HTMLElement).closest?.("tbody td[data-y]") as HTMLElement | null;
      if (!td) return;
      const i = filaDe(Number(td.dataset.y));
      if (i >= 0) cb.current.onRow?.(i);
    };
    el.addEventListener("mousedown", pulsar, true);
    el.addEventListener("click", click, true);
    el.addEventListener("dblclick", dbl);
    return () => {
      vivo = false; clearTimeout(timer);
      el.removeEventListener("mousedown", pulsar, true);
      el.removeEventListener("click", click, true);
      el.removeEventListener("dblclick", dbl);
      try { (window as any).CHAVIXTable?.destroy(el); } catch {}
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firma, buscar, clave, alto]);

  // jexcel deja en el contenedor su listener de "focus" aunque se destruya la tabla; al reutilizarlo, las
  // instancias viejas seleccionaban la primera fila. Por eso cada tabla nueva estrena un elemento.
  return <div style={{ flex: 1, minHeight: Math.min(alto, 300) }}>
    {informe && <BotonesExportar soloExcel={informe.soloExcel} soloPdf={informe.soloPdf}
      datos={async () => ({ ...aInforme(informe.titulo, cols.map((c) => c.titulo), informe.todas ? await informe.todas() : rows), resumen: informe.resumen })} />}
    <div key={`${firma}|${buscar}|${clave}|${alto}`} ref={ref} className="jx-tabla" />
  </div>;
}
