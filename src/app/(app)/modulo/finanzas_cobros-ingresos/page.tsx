import { redirect } from "next/navigation";

// Alias de la ruta heredada /modulo/finanzas_cobros-ingresos (Laravel) hacia la ruta Next.
export default function Page() {
  redirect("/finanzas/cobros-ingresos");
}
