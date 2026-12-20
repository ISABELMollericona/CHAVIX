import LegacyView from "@/components/reportes/LegacyView";
import { cfg } from "@/lib/reportes/escpos";
import { redirect } from "next/navigation";
import { getPermisos } from "@/lib/auth/usuario";

export const metadata = { title: "Informes de ventas" };

export default async function Page() {
  const { usuario, can } = await getPermisos();
  if (!usuario) redirect("/login");
  if (!can("ventas_informes") && !can("reportes_ventas")) redirect("/panel");
  return <LegacyView vista="ventas_informes" nombre={usuario.nombre} empresa={await cfg("empresa_nombre", "CHAVIX")} />;
}
