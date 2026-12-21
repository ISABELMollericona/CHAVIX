import { redirect } from "next/navigation";

// Alias de la ruta heredada /modulo/finanzas_conciliacion-bancaria (Laravel) hacia la ruta Next.
export default function Page() {
  redirect("/finanzas/conciliacion-bancaria");
}
