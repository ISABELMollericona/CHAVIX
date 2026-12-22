import { notFound } from "next/navigation";
import { getUsuarioActual } from "@/lib/auth/usuario";
import Casos from "./Casos";

export const metadata = { title: "Panel de pruebas SIAT", robots: { index: false, follow: false } };

export default async function Page() {
  const u = await getUsuarioActual();
  if (!u?.esAdmin) notFound();
  return <Casos />;
}
