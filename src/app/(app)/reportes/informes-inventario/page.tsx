import Vista from "./Vista";
import { cfg } from "@/lib/reportes/escpos";
import { redirect } from "next/navigation";
import { getPermisos } from "@/lib/auth/usuario";

export const metadata = { title: "Informes de inventario" };

export default async function Page() {
  const { usuario, can } = await getPermisos();
  if (!usuario) redirect("/login");
  if (!can("inventario_informesreportes") && !can("reportes_inventario")) redirect("/modulo/inicio");
  return <Vista nombre={usuario.nombre} empresa={await cfg("empresa_nombre", "CHAVIX")} puedeEditar={can("catalogo_productos", "editar")} />;
}
