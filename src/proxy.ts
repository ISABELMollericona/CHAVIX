import { NextResponse, type NextRequest } from "next/server";
import { COOKIE_SESION, verificarSesion } from "@/lib/auth/session";
import { controlarLicencia, licenciaActiva } from "@/lib/licencia";

// Puerta de autenticación (equivale al middleware `auth`). Los permisos finos (`permiso:modulo,accion`)
// se exigen en cada route handler / página con src/lib/auth/guard.ts, que relee rol y permisos de la BD.
// "Primer usuario" solo funciona mientras la base no tiene ningún usuario.
const PUBLICAS = ["/login", "/api/auth/login", "/api/auth/logout", "/primer-usuario", "/api/primer-usuario"];

// Sin licencia de equipo todavía se puede pedirla; la API móvil y el cron no pasan por ella.
const sinLicencia = (p: string) => p === "/licencia" || p === "/api/licencia" || p.startsWith("/api/movil/") || p.startsWith("/api/cron/");

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  // Comprobación de conexión: responde sin sesión ni licencia y sin tocar la base de datos.
  if (pathname === "/api/salud") return NextResponse.next();
  if (pathname === "/licencia" || pathname === "/api/licencia") return NextResponse.next();
  if (!licenciaActiva() || sinLicencia(pathname)) return autenticar(req);

  const licencia = await controlarLicencia(req);
  const res = licencia.permitido
    ? await autenticar(req)
    : pathname.startsWith("/api/") && pathname !== "/api/auth/login" // el formulario de login sí se redirige
      ? NextResponse.json({ success: false, error: "Este equipo no tiene licencia", codigo: "SIN_LICENCIA" }, { status: 403 })
      : NextResponse.redirect(new URL("/licencia", req.url), 303);
  licencia.aplicar(res);
  return res;
}

async function autenticar(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (PUBLICAS.includes(pathname)) {
    if (pathname === "/login" && (await verificarSesion(req.cookies.get(COOKIE_SESION)?.value))) {
      return NextResponse.redirect(new URL("/modulo/inicio", req.url));
    }
    return NextResponse.next();
  }
  // La API móvil (/api/movil/**) se autentica con su propio token Bearer (src/lib/movil), no con la cookie.
  if (pathname.startsWith("/api/movil/")) return NextResponse.next();
  // Las tareas programadas no traen cookie: cada ruta exige Authorization: Bearer CRON_SECRET (lib/cron/auth).
  if (pathname.startsWith("/api/cron/")) return NextResponse.next();
  const s = await verificarSesion(req.cookies.get(COOKIE_SESION)?.value);
  if (s) {
    const h = new Headers(req.headers);
    h.set("x-pathname", pathname);
    return NextResponse.next({ request: { headers: h } });
  }
  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ success: false, error: "No autenticado", codigo: "NOT_AUTHENTICATED" }, { status: 401 });
  }
  return NextResponse.redirect(new URL("/login", req.url));
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|m/|images|styles|css|js|legacy|.*\\.(?:png|jpg|jpeg|svg|ico|webp|css|js)$).*)"],
};
