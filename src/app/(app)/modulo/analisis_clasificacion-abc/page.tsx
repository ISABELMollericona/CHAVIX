import { redirect } from "next/navigation";

// Alias de la ruta heredada /modulo/analisis_clasificacion-abc (la plantilla Blade original) hacia la ruta Next.
export default function Page() {
  redirect("/reportes/analisis/abc");
}
