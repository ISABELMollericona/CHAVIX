import { NextResponse } from "next/server";
import { and, eq, or } from "drizzle-orm";
import { db } from "@/db";
import { subcategoria } from "@/db/schema";
import { usuarioActual } from "@/lib/inventario/acceso";
import { fail, manejar } from "@/lib/inventario/http";

/** GET /api/subcategorias?categoria_id=&solo_activas=1&incluir=ID → [{id,nombre}] (SubcategoriaController::getByCategoria) */
export async function GET(req: Request) {
  try {
    if (!(await usuarioActual())) return fail("No autenticado", 401);
    const q = new URL(req.url).searchParams;
    const cat = Number(q.get("categoria_id") ?? 0);
    if (!cat) return NextResponse.json([]);
    const incluir = Number(q.get("incluir") ?? 0);
    const filtro = q.get("solo_activas")
      ? and(eq(subcategoria.idCategoria, cat), incluir ? or(eq(subcategoria.estado, "ACTIVO"), eq(subcategoria.id, incluir)) : eq(subcategoria.estado, "ACTIVO"))
      : eq(subcategoria.idCategoria, cat);
    return NextResponse.json(await db.select({ id: subcategoria.id, nombre: subcategoria.nombre }).from(subcategoria).where(filtro));
  } catch (e) { return manejar(e); }
}
