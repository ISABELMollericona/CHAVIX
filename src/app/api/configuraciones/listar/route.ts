import { NextResponse } from "next/server";
import { and, asc, eq, notLike } from "drizzle-orm";
import { db } from "@/db";
import { configuraciones } from "@/db/schema";
import { autorizar } from "@/lib/auth/guard";
import { DEFAULTS, MASCARA_SECRETO, esClaveSecreta } from "@/lib/nucleo/config-reglas";

export async function GET(req: Request) {
  const a = await autorizar("configuraciones", "ver");
  if ("res" in a) return a.res;
  const grupo = new URL(req.url).searchParams.get("grupo");
  const defs = new Map(DEFAULTS.map((d) => [d.clave, d]));
  const w = [eq(configuraciones.activo, true), notLike(configuraciones.clave, "multisucursal%"), notLike(configuraciones.clave, "precios_sucursal%")];
  if (grupo) w.push(eq(configuraciones.grupo, grupo));
  const cfgs = await db.select().from(configuraciones).where(and(...w)).orderBy(asc(configuraciones.grupo), asc(configuraciones.clave));

  /* eslint-disable @typescript-eslint/no-explicit-any */
  let res: any[] = [];
  if (!cfgs.length) res = DEFAULTS.map((d) => ({ ...d }));
  else {
    for (const c of cfgs) {
      const d = defs.get(c.clave);
      const o: any = { id: c.id, clave: c.clave, valor: c.valor, tipo: c.tipo, grupo: c.grupo, descripcion: c.descripcion, created_at: c.createdAt, updated_at: c.updatedAt };
      if ((o.valor == null || o.valor === "null") && d && d.valor !== "") o.valor = d.valor;
      o.tipo = d?.tipo ?? o.tipo ?? "texto";
      o.grupo = o.grupo ?? d?.grupo ?? "general";
      o.descripcion = o.descripcion ?? d?.descripcion ?? o.clave;
      res.push(o);
    }
    const en = new Set(cfgs.map((c) => c.clave));
    for (const d of DEFAULTS) if (!en.has(d.clave)) res.push({ ...d });
  }
  res = res.map((c) => (esClaveSecreta(c.clave) && String(c.valor ?? "").trim() !== "" ? { ...c, valor: MASCARA_SECRETO, secreto: true } : c));
  res.sort((x, y) => String(x.grupo).localeCompare(String(y.grupo)) || String(x.clave).localeCompare(String(y.clave)));
  const agrupados: Record<string, any[]> = {};
  for (const c of res) (agrupados[c.grupo] ??= []).push(c);
  return NextResponse.json({ configuraciones: res, agrupados, grupos: [...new Set(res.map((c) => c.grupo))] });
}
