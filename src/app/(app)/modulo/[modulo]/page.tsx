import { notFound } from "next/navigation";
import VistaLegacy, { type VistaGenerada } from "@/components/legacy/VistaLegacy";
import { getPermisos } from "@/lib/auth/usuario";
import { contextoPlantilla } from "@/lib/nucleo/ctx";
import { multisucursalHabilitado } from "@/lib/nucleo/sucursales-modo";
import inicio from "@/legacy/nucleo/inicio";
import usuariosyroles from "@/legacy/nucleo/usuariosyroles";
import configuraciones from "@/legacy/nucleo/configuraciones";
import sucursales from "@/legacy/nucleo/sucursales";
import auditoria from "@/legacy/nucleo/auditoria";
import { TITULOS } from "@/legacy/nucleo/layout";
import MontarServiciosSiat from "../../configuraciones/siat/Montar";

// slug → vista. Cada módulo posterior añade sus propias rutas estáticas /modulo/<slug>, que tienen prioridad sobre esta.
const VISTAS: Record<string, { vista: VistaGenerada; permiso?: [string, string] }> = {
  inicio: { vista: inicio },
  usuariosyroles: { vista: usuariosyroles, permiso: ["usuariosyroles", "ver"] },
  configuraciones: { vista: configuraciones, permiso: ["configuraciones", "ver"] },
  sucursales: { vista: sucursales, permiso: ["sucursales", "ver"] },
  administracion_auditoria: { vista: auditoria, permiso: ["administracion_auditoria", "ver"] },
};

export async function generateMetadata({ params }: { params: Promise<{ modulo: string }> }) {
  const { modulo } = await params;
  const t = (TITULOS.modulos as Record<string, string>)[modulo] ?? (modulo === "sucursales" ? "Sucursales" : modulo === "administracion_auditoria" ? "Auditoría" : undefined);
  return t ? { title: t } : {};
}

function Prohibido({ mensaje }: { mensaje: string }) {
  return (
    <div style={{ padding: 40, textAlign: "center" }}>
      <h2 style={{ fontSize: 48, margin: 0 }}>403</h2>
      <p>{mensaje}</p>
    </div>
  );
}

export default async function ModuloPage({ params }: { params: Promise<{ modulo: string }> }) {
  const { modulo } = await params;
  const def = VISTAS[modulo];
  if (!def) notFound();
  const { usuario, can } = await getPermisos();
  if (!usuario) return null;
  if (modulo === "sucursales" && !(await multisucursalHabilitado())) notFound();
  if (def.permiso && !can(def.permiso[0], def.permiso[1])) return <Prohibido mensaje={`No tienes permiso para acceder a este módulo.`} />;
  const ctx = await contextoPlantilla({
    flags: {
      suEditar: usuario.esAdmin || can("sucursales", "editar"), suAdmin: usuario.esAdmin, multi: await multisucursalHabilitado(),
    },
    reemplazos: { __USER_NAME__: usuario.nombre,
      // Hora de Bolivia: el servidor corre en UTC y adelantaría el año la noche del 31 de diciembre.
      __ANIO__: new Intl.DateTimeFormat("en-US", { timeZone: "America/La_Paz", year: "numeric" }).format(new Date()) },
  });
  return (
    <>
      <VistaLegacy id={`modulo-${modulo}`} vista={def.vista} ctx={ctx} />
      {modulo === "configuraciones" && usuario.esAdmin && <MontarServiciosSiat />}
    </>
  );
}
