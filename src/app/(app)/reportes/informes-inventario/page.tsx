import LegacyView from "@/components/reportes/LegacyView";
import { cfg } from "@/lib/reportes/escpos";
import { redirect } from "next/navigation";
import { getPermisos } from "@/lib/auth/usuario";

export const metadata = { title: "Informes de inventario" };

export default async function Page() {
  const { usuario, can } = await getPermisos();
  if (!usuario) redirect("/login");
  if (!can("inventario_informesreportes") && !can("reportes_inventario")) redirect("/panel");
  return <LegacyView vista="inventario_informes" nombre={usuario.nombre} empresa={await cfg("empresa_nombre", "CHAVIX")} />;
}
