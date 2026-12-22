import LegacyView from "@/components/reportes/LegacyView";
import { cfg } from "@/lib/reportes/escpos";
import { redirect } from "next/navigation";
import { getPermisos } from "@/lib/auth/usuario";

export const metadata = { title: "Movimientos de inventario" };

export default async function Page() {
  const { usuario, can } = await getPermisos();
  if (!usuario) redirect("/login");
  if (!can("inventario_movimientos") && !can("inventario_ingresos") && !can("inventario_salidas")) redirect("/panel");
  return <LegacyView vista="analisis_movimientos" nombre={usuario.nombre} empresa={await cfg("empresa_nombre", "CHAVIX")} />;
}
