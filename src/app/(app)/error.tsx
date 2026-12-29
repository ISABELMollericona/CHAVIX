"use client";
import ErrorChavix from "@/components/comunes/ErrorChavix";
// Una pantalla que falla no se lleva el menú: el aviso queda en el área de contenido.
export default function Error({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <ErrorChavix codigo={500} onReintentar={reset} dentro />;
}
