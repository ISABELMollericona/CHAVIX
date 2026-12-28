"use client";
// Piezas comunes de las pantallas de inventario: exportar, imprimir, menú ☰ y menú de clic derecho.
import { useEffect, useState, type ReactNode } from "react";
import { btn, notificar } from "./ui";
import { abrirInformeCliente } from "@/lib/impresion/informe-cliente";

type Celda = string | number | null | undefined;

export function exportarExcel(filas: Celda[][], nombre: string, hoja = "Datos") {
  const X = (window as any).XLSX; // eslint-disable-line @typescript-eslint/no-explicit-any
  if (filas.length < 2) return notificar("No hay datos para exportar.", true);
  if (!X) return notificar("La librería de Excel todavía no cargó; intente de nuevo.", true);
  const libro = X.utils.book_new();
  X.utils.book_append_sheet(libro, X.utils.aoa_to_sheet(filas), hoja);
  X.writeFile(libro, `${nombre}_${new Date().toISOString().slice(0, 10)}.xlsx`);
}

const esc = (v: Celda) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Abre una ventana con la lista lista para imprimir o guardar como PDF (carta o ticket de 80 mm). */
export function imprimirLista(titulo: string, cabeceras: string[], filas: Celda[][], ticket = false, datos: [string, Celda][] = []) {
  if (!filas.length) return notificar("No hay datos para imprimir.", true);
  // Hoja carta: mismo formato que la factura en carta (cabecera con logo y negocio, tabla azul, pie "Impreso"), sin QR ni firmas.
  if (!ticket) return void abrirInformeCliente({ titulo: titulo.toUpperCase(), cabeceras: cabeceras, filas: filas.map((f) => f.map((c) => c ?? "")), datos: datos.map(([k, v]) => [k + ":", String(v ?? "")]), horizontal: cabeceras.length >= 8 }, (m) => notificar(m, true));
  const w = window.open("", "_blank");
  if (!w) return notificar("Permite ventanas emergentes para imprimir.", true);
  w.document.write(`<!doctype html><meta charset="utf-8"><title>${esc(titulo)}</title><style>@page{${ticket ? "size:80mm auto;margin:2mm" : "size:letter;margin:12mm"}}
body{font-family:Arial,sans-serif;font-size:${ticket ? "10px" : "12px"};${ticket ? "width:76mm;margin:0" : ""}}h2{margin:0 0 8px}table{width:100%;border-collapse:collapse}th,td{border-bottom:1px solid #ccc;padding:4px;text-align:left}</style>
<h2>${esc(titulo)}</h2>${datos.map(([k, v]) => `<div><b>${esc(k)}:</b> ${esc(v)}</div>`).join("")}<table><thead><tr>${cabeceras.map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead>
<tbody>${filas.map((f) => `<tr>${f.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>`);
  w.document.close(); w.focus(); setTimeout(() => w.print(), 300);
}

export type Opcion = { texto: string; accion: () => void };
const panel = { background: "#fff", border: "1px solid #ddd", borderRadius: 6, boxShadow: "0 4px 16px rgba(0,0,0,0.15)", minWidth: 220, padding: "4px 0" } as const;
const item = { display: "block", width: "100%", textAlign: "left", background: "none", border: "none", padding: "9px 16px", cursor: "pointer", fontSize: "0.93rem", color: "#333" } as const;

export function MenuOpciones({ opciones }: { opciones: Opcion[] }) {
  const [abierto, setAbierto] = useState(false);
  // En el celular el botón puede quedar a la izquierda: el menú se abre hacia la derecha para no salirse.
  const [aLaIzquierda, setALaIzquierda] = useState(false);
  return (
    <div style={{ position: "relative" }}>
      <button type="button" aria-label="Opciones" title="Opciones" style={btn("var(--primary, #0d6efd)")} onClick={(e) => { setALaIzquierda(e.currentTarget.getBoundingClientRect().right < 230); setAbierto(!abierto); }}>☰</button>
      {abierto && <>
        <div style={{ position: "fixed", inset: 0, zIndex: 900 }} onClick={() => setAbierto(false)} />
        <div style={{ ...panel, position: "absolute", ...(aLaIzquierda ? { left: 0 } : { right: 0 }), top: "calc(100% + 2px)", zIndex: 901 }}>
          {opciones.map((o) => <button key={o.texto} type="button" style={item} onClick={() => { setAbierto(false); o.accion(); }}>{o.texto}</button>)}
        </div>
      </>}
    </div>
  );
}

export function MenuContextual({ en, opciones, onCerrar }: { en: { x: number; y: number } | null; opciones: Opcion[]; onCerrar: () => void }) {
  useEffect(() => {
    if (!en) return;
    window.addEventListener("click", onCerrar);
    return () => window.removeEventListener("click", onCerrar);
  }, [en, onCerrar]);
  if (!en) return null;
  return <div style={{ ...panel, position: "fixed", left: en.x, top: en.y, zIndex: 2000 }}>
    {opciones.map((o) => <button key={o.texto} type="button" style={item} onClick={() => { onCerrar(); o.accion(); }}>{o.texto}</button>)}
  </div>;
}

export const boton = (bg: string, texto: ReactNode, accion: () => void) => <button type="button" style={btn(bg)} onClick={accion}>{texto}</button>;
