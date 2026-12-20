import LegacyView from "@/components/reportes/LegacyView";
import { cfg } from "@/lib/reportes/escpos";
import { redirect } from "next/navigation";
import { getPermisos } from "@/lib/auth/usuario";

export const metadata = { title: "Reportes avanzados" };

export default async function Page() {
  const { usuario, can } = await getPermisos();
  if (!usuario) redirect("/login");
  if (!can("reportes_avanzados")) redirect("/panel");
  return <LegacyView vista="reportes_dashboard" nombre={usuario.nombre} empresa={await cfg("empresa_nombre", "CHAVIX")} />;
}
