import { notFound } from "next/navigation";
import { diagnosticoActivo } from "@/lib/comunes/test-permisos";
import { getPermisos } from "@/lib/auth/usuario";
import { redirect } from "next/navigation";
import PermisosDashboard from "./Dashboard";

export default async function Page() {
  if (!diagnosticoActivo()) notFound();
  const { usuario, can } = await getPermisos();
  if (!usuario) redirect("/login");
  if (!can("usuariosyroles", "ver")) notFound();
  return <PermisosDashboard />;
}
