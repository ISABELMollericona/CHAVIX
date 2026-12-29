import ErrorChavix from "@/components/comunes/ErrorChavix";
// Dentro del sistema (p. ej. un módulo que no existe): el menú ya está puesto.
export default function NotFound() { return <ErrorChavix codigo={404} dentro />; }
