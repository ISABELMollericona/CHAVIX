import { redirect } from "next/navigation";

// Alias de la ruta heredada /modulo/finanzas_pagos-compras (Laravel) hacia la ruta Next.
export default function Page() {
  redirect("/finanzas/pagos-compras");
}
