import { redirect } from "next/navigation";

// Alias de la ruta heredada /modulo/reportes_inventario (la plantilla Blade original) hacia la ruta Next.
export default function Page() {
  redirect("/reportes/inventario");
}
