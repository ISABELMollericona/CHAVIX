"use client";
import { useEffect, useMemo, useState } from "react";
import LegacyView from "@/components/reportes/LegacyView";
import ProductoEditarModal from "@/components/comunes/ProductoEditarModal";

// Informes de inventario (vista heredada) + el modal de edición de producto que abre su botón "Editar".
export default function Vista({ nombre, empresa, puedeEditar }: { nombre: string; empresa: string; puedeEditar: boolean }) {
  const [id, setId] = useState<number | null>(null);
  useEffect(() => {
    const w = window as unknown as { chavixEditarProducto?: (id: number) => void };
    w.chavixEditarProducto = (n) => setId(Number(n));
    return () => { delete w.chavixEditarProducto; };
  }, []);
  // Memorizada: si LegacyView se volviera a renderizar al abrir el modal, recargaría la pantalla entera.
  const vista = useMemo(() => <LegacyView vista="inventario_informes" nombre={nombre} empresa={empresa} />, [nombre, empresa]);
  const recargar = () => {
    const w = window as unknown as Record<string, (() => void) | undefined>;
    const visible = (p: string) => !!document.getElementById(p) && document.getElementById(p)!.style.display !== "none";
    if (visible("panelGeneral")) w.buscarGeneral?.();
    if (visible("panelES")) w.buscarES?.();
  };
  return (
    <>
      {vista}
      <ProductoEditarModal productoId={id} abierto={id !== null} puedeEditar={puedeEditar} onCerrar={() => setId(null)} onGuardado={recargar} />
    </>
  );
}
