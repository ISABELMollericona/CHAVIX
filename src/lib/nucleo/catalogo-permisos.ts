import { and, eq, inArray, asc } from "drizzle-orm";
import { db } from "@/db";
import { modulos, permisos, roles, rolPermiso } from "@/db/schema";
import catalogo from "./permisos-catalogo.json";

/* eslint-disable @typescript-eslint/no-explicit-any */
const cat = catalogo as any;
type Perm = typeof permisos.$inferSelect;
type Mod = typeof modulos.$inferSelect;

export const MODULOS_DEL_MODO = ["sucursales", "inventario_traspasos"];

/** Réplica de CatalogoPermisosService::armar(). */
export async function armar(asignados: number[], delOperador: number[], operadorEsAdmin: boolean, multisucursal: boolean) {
  const asig = new Set(asignados.map(Number));
  const oper = new Set(delOperador.map(Number));
  let mods = await db.select().from(modulos).where(eq(modulos.estado, 1)).orderBy(asc(modulos.orden), asc(modulos.id));
  if (!multisucursal) mods = mods.filter((m) => !MODULOS_DEL_MODO.includes(m.slug));
  const ids = mods.map((m) => m.id);
  const todos: Perm[] = ids.length ? await db.select().from(permisos).where(inArray(permisos.idModulo, ids)).orderBy(asc(permisos.id)) : [];
  const porMod = new Map<number, Perm[]>();
  for (const p of todos) porMod.set(p.idModulo, [...(porMod.get(p.idModulo) ?? []), p]);
  const bySlug = new Map(mods.map((m) => [m.slug, m]));

  const armarModulo = (m: Mod) => {
    const def = cat.modulos[m.slug] ?? null;
    const porAccion = new Map((porMod.get(m.id) ?? []).filter((p) => p.estado === 1).map((p) => [p.accion, p]));
    const acciones: any[] = [];
    const ocultas: any[] = [];
    const item = (accion: string, p: Perm | undefined, a: any) => {
      const id = p?.id ?? null;
      const funcional = !!a.funcional;
      return {
        accion, id_permiso: id, etiqueta: a.etiqueta ?? accion.charAt(0).toUpperCase() + accion.slice(1),
        descripcion: a.descripcion ?? "", tipo: a.tipo ?? "accion", sensible: !!a.sensible, funcional,
        pendiente: funcional && !p, respaldo: a.respaldo ?? null,
        activo: id !== null && asig.has(id), asignable: id !== null && (operadorEsAdmin || oper.has(id)),
      };
    };
    if (def) {
      for (const [accion, a] of Object.entries<any>(def.acciones)) {
        const p = porAccion.get(accion);
        if (a.reemplazada_por && (a.reemplazada_por as string[]).every((x) => porAccion.has(x))) {
          if (p) ocultas.push({ id_permiso: p.id, accion, activo: asig.has(p.id), motivo: "Reemplazada por acciones específicas" });
          continue;
        }
        if (!p && !a.funcional) continue;
        acciones.push(item(accion, p, a));
      }
      for (const [accion, p] of porAccion) {
        if (!def.acciones[accion]) ocultas.push({ id_permiso: p.id, accion, activo: asig.has(p.id), motivo: "Sin uso en el sistema" });
      }
    } else {
      for (const [accion, p] of porAccion) acciones.push(item(accion, p, cat.genericas?.[accion] ?? { etiqueta: accion.charAt(0).toUpperCase() + accion.slice(1) }));
    }
    const nav = acciones.find((x) => x.tipo === "navegacion");
    return {
      slug: m.slug, nombre: def?.nombre ?? m.nombre, descripcion: def?.descripcion ?? "", icono: m.icono,
      obsoleto: !!def?.obsoleto, acciones, ocultas, id_navegacion: nav?.id_permiso ?? null,
    };
  };

  const usados = new Set<string>();
  const categorias: any[] = [];
  for (const [clave, c] of Object.entries<any>(cat.categorias)) {
    const ms: any[] = [];
    for (const slug of c.modulos as string[]) {
      const m = bySlug.get(slug);
      if (m) { ms.push(armarModulo(m)); usados.add(slug); }
    }
    if (ms.length) categorias.push({ clave, nombre: c.nombre, icono: c.icono, descripcion: c.descripcion, modulos: ms });
  }
  const otros = mods.filter((m) => !usados.has(m.slug)).map(armarModulo);
  if (otros.length) categorias.push({ clave: "otros", nombre: "Otros módulos", icono: "fa-cube", descripcion: "Módulos sin descripción en el catálogo.", modulos: otros });

  return { categorias, acciones_pendientes: (await funcionalesPendientes()).length };
}

export async function idsSensibles(): Promise<number[]> {
  const sens: Record<string, string[]> = {};
  for (const [slug, def] of Object.entries<any>(cat.modulos))
    for (const [accion, a] of Object.entries<any>(def.acciones)) if (a.sensible) (sens[slug] ??= []).push(accion);
  const slugs = Object.keys(sens);
  if (!slugs.length) return [];
  const filas = await db.select({ id: permisos.id, accion: permisos.accion, slug: modulos.slug })
    .from(permisos).innerJoin(modulos, eq(modulos.id, permisos.idModulo)).where(inArray(modulos.slug, slugs));
  return filas.filter((f) => (sens[f.slug] ?? []).includes(f.accion)).map((f) => f.id);
}

export async function etiqueta(idPermiso: number): Promise<string> {
  const [p] = await db.select({ accion: permisos.accion, slug: modulos.slug, nombre: modulos.nombre })
    .from(permisos).innerJoin(modulos, eq(modulos.id, permisos.idModulo)).where(eq(permisos.id, idPermiso));
  if (!p) return `#${idPermiso}`;
  const a = cat.modulos[p.slug]?.acciones?.[p.accion]?.etiqueta ?? p.accion.charAt(0).toUpperCase() + p.accion.slice(1);
  return `${a} (${cat.modulos[p.slug]?.nombre ?? p.nombre})`;
}

export async function funcionalesPendientes() {
  const pend: { modulo: string; accion: string; respaldo: string | null; etiqueta: string }[] = [];
  for (const [slug, def] of Object.entries<any>(cat.modulos))
    for (const [accion, a] of Object.entries<any>(def.acciones)) {
      if (!a.funcional) continue;
      const [m] = await db.select().from(modulos).where(and(eq(modulos.slug, slug), eq(modulos.estado, 1)));
      if (!m) continue;
      const [ex] = await db.select({ id: permisos.id }).from(permisos).where(and(eq(permisos.idModulo, m.id), eq(permisos.accion, accion)));
      if (!ex) pend.push({ modulo: slug, accion, respaldo: a.respaldo ?? null, etiqueta: a.etiqueta ?? accion });
    }
  return pend;
}

export async function activarAccionesFuncionales() {
  const pend = await funcionalesPendientes();
  if (!pend.length) return { creados: [] as string[], otorgados: 0 };
  const admins = (await db.select({ id: roles.id }).from(roles).where(eq(roles.esAdmin, true))).map((r) => r.id);
  const creados: string[] = [];
  let otorgados = 0;
  for (const f of pend) {
    const [m] = await db.select().from(modulos).where(eq(modulos.slug, f.modulo));
    const [nuevo] = await db.insert(permisos).values({ idModulo: m.id, accion: f.accion, estado: 1 }).returning();
    let rs = [...admins];
    if (f.respaldo) {
      const [r] = await db.select({ id: permisos.id }).from(permisos).where(and(eq(permisos.idModulo, m.id), eq(permisos.accion, f.respaldo)));
      if (r) rs = rs.concat((await db.select({ id: rolPermiso.idRol }).from(rolPermiso).where(and(eq(rolPermiso.idPermiso, r.id), eq(rolPermiso.activo, 1)))).map((x) => x.id));
    }
    for (const idRol of new Set(rs)) {
      await db.insert(rolPermiso).values({ idRol, idPermiso: nuevo.id }).onConflictDoNothing();
      otorgados++;
    }
    creados.push(`${f.modulo}.${f.accion}`);
  }
  return { creados, otorgados };
}
