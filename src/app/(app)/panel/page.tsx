import LegacyView from "@/components/reportes/LegacyView";
import { cfg } from "@/lib/reportes/escpos";
import { redirect } from "next/navigation";
import { getPermisos } from "@/lib/auth/usuario";

export const metadata = { title: "Inicio" };

export default async function Page() {
  const { usuario } = await getPermisos();
  if (!usuario) redirect("/login");
  
  return <LegacyView vista="inicio" nombre={usuario.nombre} empresa={await cfg("empresa_nombre", "CHAVIX")} />;
}
