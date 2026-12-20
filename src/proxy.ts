import { NextResponse, type NextRequest } from "next/server";
import { COOKIE_SESION, verificarSesion } from "@/lib/auth/session";

// Puerta de autenticación (equivale al middleware `auth`). Los permisos finos (`permiso:modulo,accion`)
// se exigen en cada route handler / página con src/lib/auth/guard.ts, que relee rol y permisos de la BD.
const PUBLICAS = ["/login", "/api/auth/login", "/api/auth/logout"];

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (PUBLICAS.includes(pathname)) {
    if (pathname === "/login" && (await verificarSesion(req.cookies.get(COOKIE_SESION)?.value))) {
      return NextResponse.redirect(new URL("/modulo/inicio", req.url));
    }
    return NextResponse.next();
  }
  // La API móvil (/api/movil/**) se autentica con su propio token Bearer (src/lib/movil), no con la cookie.
  if (pathname.startsWith("/api/movil/")) return NextResponse.next();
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
  matcher: ["/((?!_next/static|_next/image|favicon.ico|images|styles|css|js|legacy|.*\\.(?:png|jpg|jpeg|svg|ico|webp|css|js)$).*)"],
};
