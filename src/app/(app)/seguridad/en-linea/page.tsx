import { getPermisos } from "@/lib/auth/usuario";
import Panel from "./Panel";

export const metadata = { title: "Usuarios en línea" };

export default async function UsuariosEnLineaPage() {
  const { usuario } = await getPermisos();
  if (!usuario) return null;
  if (!usuario.esAdmin) return <div style={{ padding: 40, textAlign: "center" }}><h2>403</h2><p>Esta función es solo para administradores.</p></div>;
  return <Panel yo={usuario.id} />;
}
