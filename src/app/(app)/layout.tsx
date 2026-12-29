import { Suspense, type ReactNode } from "react";
import { redirect } from "next/navigation";
import Script from "next/script";
import ShellScripts from "@/components/legacy/ShellScripts";
import { AjustarAlto } from "@/components/AjustarAlto";
import { FilaActiva } from "@/components/FilaActiva";
import { ListaConBuscador } from "@/components/ListaConBuscador";
import AlertaCufd from "@/components/comunes/AlertaCufd";
import SelectorEncabezado from "@/components/comunes/SelectorEncabezado";
import { sucursalesDelUsuario } from "@/lib/nucleo/sucursal-activa";
import Presencia from "@/components/comunes/Presencia";
import { getUsuarioActual } from "@/lib/auth/usuario";
import { contextoPlantilla } from "@/lib/nucleo/ctx";
import { reescribirHrefs, rutaOriginal } from "@/lib/nucleo/rutas";
import { renderPlantilla } from "@/lib/nucleo/plantilla";
import { obtenerConfig } from "@/lib/nucleo/configuraciones";
import { ASIDE, HEADER, TITULOS } from "@/legacy/nucleo/layout";
import SHELL_CSS from "@/legacy/nucleo/shell-css";
import { duenoActual } from "@/lib/programador/acceso";

const CSS = [
  "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap",
  "https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css",
  "https://cdn.jsdelivr.net/npm/bootstrap@5.3.2/dist/css/bootstrap.min.css",
  "/styles/global.css", "/css/scrollbar.css",
  "https://bossanova.uk/jspreadsheet/v4/jexcel.css", "https://jsuites.net/v4/jsuites.css", "/styles/jspreadsheet-isfarma.css", "/styles/movil/index.css", "/styles/aside-toggle.css",
];

function titulo(pathname: string) {
  const seg = pathname.replace(/^\/+/, "").split("/");
  if (pathname === "/programador") return "Guía del programador";
  if (pathname === "/modulo/ventas_sininternet") return "Ventas — Por enviar";
  if (pathname.startsWith("/seguridad/en-linea")) return "Usuarios en línea";
  if (seg[0] === "modulo" && seg[1] && TITULOS.modulos[seg[1] as keyof typeof TITULOS.modulos]) return TITULOS.modulos[seg[1] as keyof typeof TITULOS.modulos];
  if (seg[0] && TITULOS.directas[seg[0] as keyof typeof TITULOS.directas]) return TITULOS.directas[seg[0] as keyof typeof TITULOS.directas];
  return "Panel de gestión";
}

// Equivale a menu.blade.php (layout) + layout/aside + layout/header. Con cacheComponents la sesión se lee bajo <Suspense>.
async function Shell({ children }: { children: ReactNode }) {
  const usuario = await getUsuarioActual();
  if (!usuario) redirect("/login");
  const base = await contextoPlantilla();
  const ctx = { ...base, pathname: rutaOriginal(base.pathname ?? ""), flags: { ADMIN: usuario.esAdmin } };
  const rep = { __TITULO__: titulo(ctx.pathname ?? ""), __INICIAL__: usuario.nombre.charAt(0).toUpperCase(), __NOMBRE__: usuario.nombre };
  let aside = reescribirHrefs(renderPlantilla(ASIDE, ctx));
  // Solo el dueño (PROGRAMADOR_USUARIO) ve este enlace; la página y sus peticiones lo vuelven a comprobar.
  if (await duenoActual()) {
    const enlace = `<a href="/programador" class="sidebar-nav-item${ctx.pathname === "/programador" ? " active" : ""}"><span class="sidebar-icon"><i class="fas fa-code"></i></span><span class="sidebar-label">Guía del programador</span></a>`;
    aside = aside.replace(/(<div class="sidebar-logout-area">)/, `<div style="padding:4px 0">${enlace}</div>$1`);
  }
  const sucs = await sucursalesDelUsuario();
  const header = renderPlantilla(HEADER, { ...ctx, reemplazos: rep }).replace(/(class="CHAVIX-header-right"[^>]*>)/, '$1<div id="chavix-sucursal-slot"></div>');
  const [nombre, nit, direccion, telefono] = await Promise.all([obtenerConfig("empresa_nombre", "CHAVIX"), obtenerConfig("empresa_nit", ""), obtenerConfig("empresa_direccion", ""), obtenerConfig("empresa_telefono", "")]);
  const pv = Number(await obtenerConfig("siat_codigo_punto_venta", "0")) || 0;
  const [razonSocial, nombreNegocio, logo, ciudad, sucursal, incluirLogo, footer] = await Promise.all([obtenerConfig("empresa_razon_social", nombre), obtenerConfig("empresa_nombre_negocio", nombre), obtenerConfig("empresa_logo_path", ""), obtenerConfig("empresa_ciudad", ""), obtenerConfig("empresa_sucursal", "0"), obtenerConfig("invoice_include_logo", "1"), obtenerConfig("invoice_footer_text", "")]);
  const logoImp: string = logo || (await obtenerConfig("invoice_logo_path", "")) || "";
  const empresa = { nombre, nit, direccion, telefono, razonSocial, nombreNegocio, ciudad, sucursal, footer, logo: /^(0|false|off|no)$/i.test(incluirLogo ?? "1") ? "" : logoImp ? (/^(data:|https?:)/i.test(logoImp) ? logoImp : "/" + logoImp.replace(/^public\//, "").replace(/^\/+/, "")) : "" };
  const empresaJs = JSON.stringify(empresa).replace(/</g, "\\u003c");
  const globales = `window.USER_ID=${usuario.id};window.USER_NAME=${JSON.stringify(usuario.nombre)};window.SUCURSAL_ID=${sucs.actual};window.SIAT_CODIGO_PUNTO_VENTA=${pv};window._ID=null;window._NOMBRE="";window.chavixEmpresa=${empresaJs};`;
  const tema = "(function(){var t=localStorage.getItem('CHAVIX-theme');if(t)document.documentElement.setAttribute('data-theme',t);var f=localStorage.getItem('CHAVIX-font-size');if(f)document.documentElement.setAttribute('data-font-size',f);try{if(sessionStorage.getItem('chavix-aside-collapsed')==='1')document.documentElement.setAttribute('data-aside','collapsed');}catch(e){}window.openMobileSidebar=window.openMobileSidebar||function(){window.__abrirMenu=1;};['toggleNotifDropdown','toggleDropdown','closeMobileSidebar','toggleSidebarDesktop'].forEach(function(n){if(!window[n]){var st=function(){(window.__pendiente=window.__pendiente||[]).push([n,[].slice.call(arguments)]);};st.__stub=1;window[n]=st;}});})();";
  return (
    <>
      {CSS.map((href) => <link key={href} rel="stylesheet" href={href} precedence="chavix" />)}
      <style dangerouslySetInnerHTML={{ __html: SHELL_CSS }} />
      {/* Varias pantallas heredadas leen este meta; sin él fallaban con TypeError. */}
      <meta name="csrf-token" content="" />
      <script dangerouslySetInnerHTML={{ __html: tema + globales }} />
      {/* Trabajo sin internet: motor de envío de ventas pendientes y aviso de conexión. */}
      <Script src="/offline/sync.js" strategy="afterInteractive" />
      <Script src="/js/chavix-conexion.js" strategy="afterInteractive" />
      <Script src="/offline/pos.js" strategy="afterInteractive" />
      <div className="sidebar-overlay" id="sidebarOverlay" />
      <div id="CHAVIX-toast-container" style={{ position: "fixed", top: 64, right: 16, zIndex: 99999, display: "flex", flexDirection: "column", gap: 8, pointerEvents: "none", maxWidth: 380, width: "100%" }} />
      <div className="CHAVIX-layout">
        <aside className="CHAVIX-sidebar-wrapper" id="sidebarWrapper" dangerouslySetInnerHTML={{ __html: aside }} />
        <div className="CHAVIX-main-wrapper" id="mainWrapper">
          <div style={{ display: "contents" }} dangerouslySetInnerHTML={{ __html: header }} />
          <Suspense fallback={null}><AlertaCufd /></Suspense>
          {sucs.lista.length > 0 && <SelectorEncabezado lista={sucs.lista} seleccion={sucs.actual} />}
          <div className="CHAVIX-content">
            <ShellScripts />
            <Presencia />
            <FilaActiva />
            <AjustarAlto />
            <ListaConBuscador />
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
