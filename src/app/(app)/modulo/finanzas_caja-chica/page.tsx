import { redirect } from "next/navigation";

// Alias de la ruta heredada /modulo/finanzas_caja-chica (Laravel) hacia la ruta Next.
export default function Page() {
  redirect("/finanzas/caja-chica");
}
