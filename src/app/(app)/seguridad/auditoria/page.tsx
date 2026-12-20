import VistaLegacy from "@/components/legacy/VistaLegacy";
import { getPermisos } from "@/lib/auth/usuario";
import { contextoPlantilla } from "@/lib/nucleo/ctx";
import seguridad from "@/legacy/nucleo/seguridad";

export default async function SeguridadAuditoriaPage() {
  const { usuario } = await getPermisos();
  if (!usuario) return null;
  if (!usuario.esAdmin) return <div style={{ padding: 40, textAlign: "center" }}><h2>403</h2><p>Esta función es solo para administradores.</p></div>;
  return <VistaLegacy id="seguridad-auditoria" vista={seguridad} ctx={await contextoPlantilla()} />;
}
