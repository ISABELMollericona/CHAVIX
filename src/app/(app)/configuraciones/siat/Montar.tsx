"use client";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import ServiciosSiat from "./ServiciosSiat";

/** Monta la tarjeta dentro de `#cfgSiatServicios`, que el script de Configuraciones crea (y vuelve a crear al recargar la lista). */
export default function MontarServiciosSiat() {
  const [destino, setDestino] = useState<Element | null>(null);
  useEffect(() => {
    const buscar = () => setDestino(document.getElementById("cfgSiatServicios"));
    buscar();
    const o = new MutationObserver(buscar);
    o.observe(document.body, { childList: true, subtree: true });
    return () => o.disconnect();
  }, []);
  return destino ? createPortal(<ServiciosSiat />, destino) : null;
}
