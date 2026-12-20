import { NextResponse } from "next/server";
import { autorizar, autenticado, type Autorizado } from "@/lib/auth/guard";
import { manejarVenta } from "./comun";

type Ctx<P> = { params: Promise<P> };
type Fn<P> = (a: Autorizado, req: Request, p: P) => Promise<NextResponse | Response | object>;

/** Envuelve un handler: permiso (modulo "a|b", accion) o solo autenticado (modulo = null) + manejo de errores. */
export function con<P = Record<string, never>>(modulo: string | null, accion: string | ((req: Request) => string), fn: Fn<P>) {
  return async (req: Request, ctx?: Ctx<P>) => {
    try {
      const ac = typeof accion === "function" ? accion(req) : accion;
      const a = modulo ? await autorizar(modulo, ac) : await autenticado();
      if ("res" in a) return a.res;
      const r = await fn(a.ok, req, (ctx ? await ctx.params : {}) as P);
      return r instanceof Response ? r : NextResponse.json(r);
    } catch (e) { return manejarVenta(e); }
  };
}
