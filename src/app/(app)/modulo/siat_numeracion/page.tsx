import { getPermisos } from "@/lib/auth/usuario";
import Numeracion from "./Numeracion";

export const metadata = { title: "Numeración de facturas" };

export default async function Page() {
  const { usuario, can } = await getPermisos();
  if (!usuario || !can("configuraciones", "ver")) return <div style={{ padding: 40, textAlign: "center" }}>No tienes permiso para acceder a este módulo.</div>;
  return <Numeracion />;
}
