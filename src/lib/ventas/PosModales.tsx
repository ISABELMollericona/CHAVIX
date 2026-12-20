"use client";
import { useEffect, useState } from "react";
import ProductoEditarModal from "@/components/comunes/ProductoEditarModal";
import PosDisponibilidadModal from "@/components/comunes/PosDisponibilidadModal";

type W = Window & { productoIdContexto?: number | null; selectedProductoIdx?: number; productosRaw?: { id: number }[]; openProductModal?: (edit: boolean) => void; posDispAbrir?: (id: number) => void; ocultarContextMenuProductos?: () => void };

/**
 * Puente entre la vista de facturación (JS original) y los modales React: el menú contextual del catálogo llama a
 * window.openProductModal(edit) (editar/ver producto) y, si hay multisucursal, a "Ver disponibilidad en sucursales".
 */
export default function PosModales({ puedeEditar, disponibilidad }: { puedeEditar: boolean; disponibilidad: boolean }) {
  const [prod, setProd] = useState<{ id: number; edit: boolean } | null>(null);
  const [disp, setDisp] = useState<number | null>(null);

  useEffect(() => {
    const w = window as W;
    w.openProductModal = (edit: boolean) => {
      let pid = w.productoIdContexto ?? null;
      if (!pid && typeof w.selectedProductoIdx !== "undefined" && w.productosRaw?.[w.selectedProductoIdx]) pid = w.productosRaw[w.selectedProductoIdx].id;
      if (pid) setProd({ id: pid, edit });
    };
    w.posDispAbrir = (id: number) => setDisp(id);
    return () => { delete w.openProductModal; delete w.posDispAbrir; };
  }, []);

  useEffect(() => {
    if (!disponibilidad) return;
    const w = window as W;
    const agregar = () => {
      const menu = document.getElementById("contextMenuProductos");
      if (!menu || document.getElementById("posDispOpcion")) return !!menu;
      menu.insertAdjacentHTML("beforeend",
        '<div class="context-menu-divider" style="height:1px;background:#e9ecef;margin:4px 8px"></div>'
        + '<div class="context-menu-item" id="posDispOpcion" role="menuitem" tabindex="0" style="padding:10px 16px;font-size:13px;color:#1e293b;cursor:pointer;display:flex;align-items:center;gap:10px;margin:2px 4px;border-radius:5px">'
        + '<i class="fas fa-store" style="color:#0d6e8a;font-size:14px;width:18px;text-align:center" aria-hidden="true"></i> Ver disponibilidad en sucursales</div>');
      const abrir = () => { w.ocultarContextMenuProductos?.(); if (w.productoIdContexto) setDisp(w.productoIdContexto); };
      const op = document.getElementById("posDispOpcion")!;
      op.addEventListener("click", abrir);
      op.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); abrir(); } });
      return true;
    };
    if (agregar()) return;
    const mo = new MutationObserver(() => { if (agregar()) mo.disconnect(); });
    mo.observe(document.body, { childList: true });
    return () => mo.disconnect();
  }, [disponibilidad]);

  return (
    <>
      <ProductoEditarModal productoId={prod?.id ?? null} abierto={!!prod} puedeEditar={puedeEditar && !!prod?.edit} onCerrar={() => setProd(null)} />
      {disp != null && <PosDisponibilidadModal productoId={disp} onCerrar={() => setDisp(null)} />}
    </>
  );
}
