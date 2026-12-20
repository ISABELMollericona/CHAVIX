"use client";
import ErrorChavix from "@/components/comunes/ErrorChavix";
export default function Error({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <ErrorChavix codigo={500} onReintentar={reset} />;
}
