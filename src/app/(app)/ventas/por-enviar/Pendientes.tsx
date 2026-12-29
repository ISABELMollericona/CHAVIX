"use client";
import { useEffect, useRef } from "react";

// Los mismos identificadores de /offline/index.html: la lógica es la de /offline/venta.js, sin cambios.
const HTML = `
<div class="pve-cabecera">
  <h2><i class="fas fa-cloud-arrow-up" aria-hidden="true"></i> Ventas por enviar</h2>
  <span id="cajero"></span>
  <span id="estado"></span>
  <button type="button" class="gris" id="actualizar">Actualizar productos</button>
  <button type="button" class="verde" id="enviar">Enviar pendientes</button>
  <a class="boton" href="/modulo/ventas_facturacion">Volver a Facturación</a>
</div>
<div id="aviso" role="status"></div>
<div id="envio" role="alert"></div>
<div hidden>
  <small id="copia"></small><input type="search" id="buscar" aria-label="Buscar producto"><div id="resultados"></div>
  <div id="carrito"></div><span id="total">0.00</span>
  <select id="pago" aria-label="Forma de pago"><option value="monto_efectivo">Efectivo</option><option value="monto_qr">QR</option><option value="monto_tarjeta">Tarjeta</option></select>
  <button type="button" id="cobrar">Guardar venta</button>
</div>
<section>
  <h3>Pendientes de enviar</h3>
  <div id="pendientes"></div>
</section>`;

const CSS = `
.pve{padding:16px;color:#1a2836}
.pve-cabecera,.pve section{background:#fff;border-radius:10px;box-shadow:0 1px 4px rgba(0,0,0,.08);padding:14px 16px;margin-bottom:12px}
.pve-cabecera{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
.pve h2{font-size:1.15rem;font-weight:700;margin:0;flex:1 1 220px} .pve h2 i{color:#4aa8a2;margin-right:8px}
.pve h3{font-size:1rem;font-weight:700;margin:0 0 8px}
.pve #estado{padding:4px 10px;border-radius:12px;font-size:.85rem;font-weight:600;color:#fff}
.pve button,.pve a.boton{font:inherit;font-weight:600;border:0;border-radius:6px;padding:8px 14px;background:#0d6efd;color:#fff;cursor:pointer;text-decoration:none}
.pve button.gris{background:#546e7a} .pve button.rojo{background:#c62828} .pve button.verde{background:#2e7d32} .pve button:disabled{opacity:.5;cursor:default}
.pve .fila{display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:8px 6px;border-bottom:1px solid #eee}
.pve .fila>span{flex:1 1 220px;min-width:0} .pve .fila small{color:#777;display:block}
.pve #pendientes>.fila.activa{background:#d6e7ff;box-shadow:inset 0 0 0 2px #0d6efd} .pve .fila.activa small{color:#1a2836}
.pve #aviso,.pve #envio{margin:0 0 12px;padding:10px 12px;border-radius:8px;display:none;gap:8px;align-items:center;flex-wrap:wrap}
.pve #aviso{background:#fff3cd} .pve #envio{background:#ffe0b2;border:2px solid #e65100;font-weight:600}
.pve #aviso>span,.pve #envio>span{flex:1;min-width:220px}
@media(max-width:575px){.pve{padding:10px}.pve-cabecera button,.pve-cabecera a.boton{flex:1 1 100%;text-align:center}}`;

const ARCHIVOS = ["/offline/sync.js", "/offline/venta.js"];

export default function Pendientes() {
  const caja = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const nodo = caja.current;
    if (!nodo || nodo.dataset.listo) return; // venta.js engancha sus botones una sola vez
    nodo.dataset.listo = "1";
    // En orden: venta.js necesita el motor de envío (sync.js no hace nada si ya está cargado).
    for (const src of ARCHIVOS) {
      const s = document.createElement("script");
      s.src = src;
      s.async = false;
      document.body.appendChild(s);
    }
  }, []);
  return (
    <>
      <style>{CSS}</style>
      <div ref={caja} className="pve" dangerouslySetInnerHTML={{ __html: HTML }} />
    </>
  );
}
