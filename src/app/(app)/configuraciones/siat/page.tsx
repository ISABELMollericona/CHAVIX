import { notFound } from "next/navigation";
import { getUsuarioActual } from "@/lib/auth/usuario";
import Panel from "./Panel";

export const metadata = { title: "Servicios SIAT", robots: { index: false, follow: false } };

export default async function Page() {
  const u = await getUsuarioActual();
  if (!u?.esAdmin) notFound();
  return <Panel />;
}
