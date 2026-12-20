import { notFound } from "next/navigation";
import { getUsuarioActual } from "@/lib/auth/usuario";
import { FRASE } from "@/lib/comunes/numeracion-admin";
import Panel from "./Panel";

export const metadata = { robots: { index: false, follow: false } };

// Panel oculto: 404 para quien no es administrador (admin.oculto).
export default async function Page() {
  const u = await getUsuarioActual();
  if (!u?.esAdmin) notFound();
  return <Panel frase={FRASE} />;
}
