"use client";
import ServiciosSiat from "./ServiciosSiat";
import { Icono } from "../../siat/estilos";

/* Fuera de Configuraciones no está la hoja de las tarjetas «cfg-*»: se repite aquí con las variables del tema. */
const CSS = `
.st-solo{max-width:860px;margin:0 auto}
.st-solo .cfg-card{background:var(--bg-card);border:1px solid var(--border-color);border-radius:10px;box-shadow:var(--shadow-sm);overflow:hidden}
.st-solo .cfg-card-header{display:flex;align-items:center;gap:12px;padding:12px 16px;border-bottom:1px solid var(--border-color)}
.st-solo .cfg-icon{width:36px;height:36px;border-radius:8px;display:flex;align-items:center;justify-content:center;flex:none}
.st-solo .cfg-title{font-weight:700;color:var(--primary-dark);font-size:var(--font-size-base)}
.st-solo .cfg-subtitle{font-size:var(--font-size-xs);color:var(--text-secondary)}
.st-solo .cfg-card-body{padding:16px}
`;

export default function Panel() {
  return (
    <div className="st-wrap st-solo">
      <style href="chavix-siat-solo" precedence="chavix">{CSS}</style>
      <a className="st-enlace" href="/modulo/configuraciones"><Icono i="arrow-left" /> Volver a Configuraciones</a>
      <ServiciosSiat />
    </div>
  );
}
