import { Suspense } from "react";
import { unstable_rethrow } from "next/navigation";
import AppLayout from "@/app/(app)/layout";
import { getUsuarioActual } from "@/lib/auth/usuario";
import ErrorChavix from "./ErrorChavix";

// Con sesión iniciada el aviso se muestra dentro del sistema; sin sesión, solo la tarjeta.
async function Contenido({ codigo, mensaje }: { codigo: number; mensaje?: string }) {
  // Si no se puede leer la sesión (base caída), el aviso sale igual, sin menú.
  const usuario = await getUsuarioActual().catch((error) => { unstable_rethrow(error); return null; });
  if (!usuario) return <ErrorChavix codigo={codigo} mensaje={mensaje} />;
  return <AppLayout><ErrorChavix codigo={codigo} mensaje={mensaje} dentro /></AppLayout>;
}

export default function ErrorConMenu(props: { codigo: number; mensaje?: string }) {
  return <Suspense fallback={null}><Contenido {...props} /></Suspense>;
}
