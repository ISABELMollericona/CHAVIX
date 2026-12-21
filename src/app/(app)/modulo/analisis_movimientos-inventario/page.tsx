import { redirect } from "next/navigation";

// Alias de la ruta heredada /modulo/analisis_movimientos-inventario (la plantilla Blade original) hacia la ruta Next.
export default function Page() {
  redirect("/reportes/analisis/movimientos");
}
