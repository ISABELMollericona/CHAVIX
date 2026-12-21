import { Suspense, type ReactNode } from "react";
import { redirect } from "next/navigation";
import ShellScripts from "@/components/legacy/ShellScripts";
import { getUsuarioActual } from "@/lib/auth/usuario";
import { contextoPlantilla } from "@/lib/nucleo/ctx";
import { reescribirHrefs, rutaOriginal } from "@/lib/nucleo/rutas";
import { renderPlantilla } from "@/lib/nucleo/plantilla";
import { obtenerConfig } from "@/lib/nucleo/configuraciones";
import { ASIDE, HEADER, TITULOS } from "@/legacy/nucleo/layout";
import SHELL_CSS from "@/legacy/nucleo/shell-css";

const CSS = [
  "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap",
  "https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css",
  "https://cdn.jsdelivr.net/npm/bootstrap@5.3.2/dist/css/bootstrap.min.css",
  "/styles/global.css", "/css/scrollbar.css",
  "https://bossanova.uk/jspreadsheet/v4/jexcel.css", "https://jsuites.net/v4/jsuites.css", "/styles/jspreadsheet-isfarma.css",
];

function titulo(pathname: string) {
  const seg = pathname.replace(/^\/+/, "").split("/");
  if (seg[0] === "modulo" && seg[1] && TITULOS.modulos[seg[1] as keyof typeof TITULOS.modulos]) return TITULOS.modulos[seg[1] as keyof typeof TITULOS.modulos];
  if (seg[0] && TITULOS.directas[seg[0] as keyof typeof TITULOS.directas]) return TITULOS.directas[seg[0] as keyof typeof TITULOS.directas];
  return "Panel de gestión";
}

// Equivale a menu.blade.php (layout) + layout/aside + layout/header. Con cacheComponents la sesión se lee bajo <Suspense>.
async function Shell({ children }: { children: ReactNode }) {
  const usuario = await getUsuarioActual();
  if (!usuario) redirect("/login");
  const base = await contextoPlantilla();
  const ctx = { ...base, pathname: rutaOriginal(base.pathname ?? "") };
  const rep = { __TITULO__: titulo(ctx.pathname ?? ""), __INICIAL__: usuario.nombre.charAt(0).toUpperCase(), __NOMBRE__: usuario.nombre };
  const aside = reescribirHrefs(renderPlantilla(ASIDE, ctx));
  const header = renderPlantilla(HEADER, { ...ctx, reemplazos: rep });
  const [nombre, nit, direccion, telefono] = await Promise.all([obtenerConfig("empresa_nombre", "CHAVIX"), obtenerConfig("empresa_nit", ""), obtenerConfig("empresa_direccion", ""), obtenerConfig("empresa_telefono", "")]);
  const empresa = { nombre, nit, direccion, telefono };
  const empresaJs = JSON.stringify(empresa).replace(/</g, "\\u003c");
  const globales = `window.USER_ID=${usuario.id};window.USER_NAME=${JSON.stringify(usuario.nombre)};window.SUCURSAL_ID=1;window._ID=null;window._NOMBRE="";window.chavixEmpresa=${empresaJs};`;
  const tema = "(function(){var t=localStorage.getItem('CHAVIX-theme');if(t)document.documentElement.setAttribute('data-theme',t);var f=localStorage.getItem('CHAVIX-font-size');if(f)document.documentElement.setAttribute('data-font-size',f);})();";
  return (
    <>
      {CSS.map((href) => <link key={href} rel="stylesheet" href={href} precedence="chavix" />)}
      <style dangerouslySetInnerHTML={{ __html: SHELL_CSS }} />
      <script dangerouslySetInnerHTML={{ __html: tema + globales }} />
      <div className="sidebar-overlay" id="sidebarOverlay" />
      <div id="CHAVIX-toast-container" style={{ position: "fixed", top: 64, right: 16, zIndex: 99999, display: "flex", flexDirection: "column", gap: 8, pointerEvents: "none", maxWidth: 380, width: "100%" }} />
      <div className="CHAVIX-layout">
        <aside className="CHAVIX-sidebar-wrapper" id="sidebarWrapper" dangerouslySetInnerHTML={{ __html: aside }} />
        <div className="CHAVIX-main-wrapper" id="mainWrapper">
          <div style={{ display: "contents" }} dangerouslySetInnerHTML={{ __html: header }} />
          <div className="CHAVIX-content">
            <ShellScripts />
            {children}
          </div>
        </div>
      </div>
    </>
  );
}

export default function AppLayout({ children }: { children: ReactNode }) {
  return <Suspense fallback={null}><Shell>{children}</Shell></Suspense>;
}
