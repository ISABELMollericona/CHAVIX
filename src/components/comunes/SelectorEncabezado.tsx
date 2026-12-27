"use client";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import SelectorSucursal, { type SucursalOpt } from "./SelectorSucursal";

/** El encabezado es HTML heredado: el selector se monta en el hueco #chavix-sucursal-slot. */
export default function SelectorEncabezado({ lista, seleccion }: { lista: SucursalOpt[]; seleccion: number }) {
  const [hueco, setHueco] = useState<HTMLElement | null>(null);
  useEffect(() => setHueco(document.getElementById("chavix-sucursal-slot")), []);
  return hueco ? createPortal(<SelectorSucursal lista={lista} seleccion={seleccion} puedeVerTodas={false} />, hueco) : null;
}
