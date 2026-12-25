import { eq } from "drizzle-orm";
import { db } from "@/db";
import { usuarios, roles, modulos, permisos, rolPermiso } from "@/db/schema";
import { permisosDeRol } from "@/lib/auth/usuario";
import esperados from "./permisos-esperados.json";

// Port de TestPermisosController. Solo responde con RUTAS_DIAGNOSTICO=true (middleware `diagnostico`).
export const ACCIONES = ["ver", "crear", "editar", "eliminar"];
export const diagnosticoActivo = () => ["1", "true"].includes(String(process.env.RUTAS_DIAGNOSTICO ?? "").toLowerCase());

export function validarPermiso(rolNombre: string, slug: string, accion: string, tiene: boolean) {
  const delRol = (esperados as Record<string, Record<string, string[]>>)[rolNombre] ?? {};
  const s = slug.toLowerCase();
  const variantes = [s.replace(/[ -]/g, ""), s.replace(/ /g, "_"), s.replace(/[ -]/g, "_"), s];
  let enModulo: string[] = [];
  for (const v of variantes) if (delRol[v]) { enModulo = delRol[v]; break; }
  return tiene === enModulo.includes(accion) ? "CORRECTO ✅" : "INCORRECTO ❌";
}

/** Equivale a User/Rol::tienePermiso (admin pasa siempre; rol inactivo nunca). */
export async function cargarBase() {
  const us = await db.select({ id: usuarios.id, nombre: usuarios.nombre, email: usuarios.email, estado: usuarios.estado, idRol: usuarios.idRol }).from(usuarios);
  const rs = await db.select().from(roles);
  const ms = await db.select().from(modulos);
  const cache = new Map<number, Set<string>>();
  const setDe = async (id: number) => { if (!cache.has(id)) cache.set(id, await permisosDeRol(id)); return cache.get(id)!; };
  const tiene = async (rol: { id: number; esAdmin: boolean; estado: number }, slug: string, accion: string) =>
    rol.esAdmin ? true : rol.estado !== 1 ? false : (await setDe(rol.id)).has(`${slug}:${accion}`);
  return { us, rs, ms, tiene, rolPorId: new Map(rs.map((r) => [r.id, r])) };
}

const pct = (a: number, b: number) => (b ? Math.round((a / b) * 10000) / 100 : 0);
const hora = () => new Date().toTimeString().slice(0, 8);

export async function ejecutarPruebas() {
  const { us, rs, ms, tiene, rolPorId } = await cargarBase();
  const res: Record<string, unknown>[] = [];
  for (const u of us) {
    const rol = u.idRol ? rolPorId.get(u.idRol) : null;
    if (!rol) continue;
    for (const m of ms) for (const a of ACCIONES) {
      const t = await tiene(rol, m.slug, a);
      const v = validarPermiso(rol.nombre, m.slug, a, t);
      res.push({ usuario_id: u.id, usuario_nombre: u.nombre, rol_nombre: rol.nombre, rol_id: u.idRol, modulo_slug: m.slug, modulo_nombre: m.nombre,
        modulo_id: m.id, accion: a, tiene_permiso: t ? "SÍ" : "NO", tiene_permiso_bool: t, validacion: v, es_correcto: v.includes("CORRECTO"), timestamp: hora() });
    }
  }
  const asignados = await db.select({ r: rolPermiso.idRol, m: permisos.idModulo, a: permisos.accion }).from(rolPermiso).innerJoin(permisos, eq(permisos.id, rolPermiso.idPermiso)).where(eq(rolPermiso.activo, 1));
  const set = new Set(asignados.map((x) => `${x.r}:${x.m}:${x.a}`));
  const matriz = rs.map((r) => ({ rol_id: r.id, rol_nombre: r.nombre, modulos: ms.map((m) => ({
    modulo_id: m.id, modulo_slug: m.slug, modulo_nombre: m.nombre, acciones: Object.fromEntries(ACCIONES.map((a) => [a, set.has(`${r.id}:${m.id}:${a}`)])) })) }));
  const ok = res.filter((x) => x.es_correcto).length;
  const agrupar = (clave: string, etiqueta: string, nombre: string) => {
    const g = new Map<string, Record<string, unknown>[]>();
    for (const x of res) { const k = String(x[clave]); g.set(k, [...(g.get(k) ?? []), x]); }
    return [...g.values()].map((l) => { const c = l.filter((x) => x.es_correcto).length;
      return { [etiqueta]: l[0][nombre], total: l.length, correctos: c, incorrectos: l.length - c, porcentaje: pct(c, l.length) }; });
  };
  return {
    total_pruebas: res.length, total_usuarios: us.length, total_roles: rs.length, total_modulos: ms.length, acciones_probadas: ACCIONES,
    resultados_globales: { correctas: ok, incorrectas: res.length - ok, porcentaje_exito: pct(ok, res.length) },
    resultados_por_modulo: agrupar("modulo_slug", "modulo", "modulo_nombre"), resultados_por_rol: agrupar("rol_nombre", "rol", "rol_nombre"),
    matriz_roles: matriz, detalles_completos: res,
  };
}

export async function pruebasUsuario(userId: number) {
  const { us, ms, tiene, rolPorId } = await cargarBase();
  const u = us.find((x) => x.id === userId);
  const rol = u?.idRol ? rolPorId.get(u.idRol) : null;
  if (!u || !rol) return null;
  const resultados = [];
  for (const m of ms) {
    const p: Record<string, boolean> = {}, v: Record<string, string> = {};
    for (const a of ACCIONES) { p[a] = await tiene(rol, m.slug, a); v[a] = validarPermiso(rol.nombre, m.slug, a, p[a]); }
    resultados.push({ modulo: m.nombre, slug: m.slug, icono: m.icono, permisos: p, validaciones: v, tiene_acceso_total: Object.values(p).every(Boolean) });
  }
  return { usuario: { id: u.id, nombre: u.nombre, email: u.email, rol: rol.nombre }, modulos_probados: resultados.length,
    acceso_total_a: resultados.filter((r) => r.tiene_acceso_total).length, resultados };
}

export async function simularAcceso(userId: number, modulo: string, accion: string) {
  const { us, tiene, rolPorId } = await cargarBase();
  const u = us.find((x) => x.id === userId); const rol = u?.idRol ? rolPorId.get(u.idRol) : null;
  if (!u || !rol) return null;
  const ok = await tiene(rol, modulo, accion);
  return { usuario: u.nombre, rol: rol.nombre, modulo, accion, acceso_permitido: ok, mensaje: ok ? "✅ Acceso PERMITIDO" : "❌ Acceso DENEGADO",
    timestamp: new Date().toISOString().replace("T", " ").slice(0, 19) };
}

export async function reportePermisos() {
  const { rs, ms, tiene } = await cargarBase();
  const asignados = await db.select({ r: rolPermiso.idRol }).from(rolPermiso).where(eq(rolPermiso.activo, 1));
  const out = [];
  for (const r of rs) {
    const det: Record<string, Record<string, boolean>> = {};
    for (const m of ms) { det[m.nombre] = {}; for (const a of ACCIONES) det[m.nombre][a] = await tiene(r, m.slug, a); }
    out.push({ rol: r.nombre, descripcion: r.descripcion, total_permisos: asignados.filter((x) => x.r === r.id).length, permisos_detallado: det });
  }
  return out;
}

const CRITICAS = [
  ["usuariosyroles", "crear", "Crear usuario"], ["usuariosyroles", "editar", "Editar permisos"], ["usuariosyroles", "eliminar", "Eliminar usuario"],
  ["catalogo_productos", "eliminar", "Eliminar producto"], ["compras_pedidos", "crear", "Crear compra"], ["finanzas", "editar", "Modificar finanzas"],
];
export async function testSeguridad(userId: number) {
  const { us, tiene, rolPorId } = await cargarBase();
  const u = us.find((x) => x.id === userId); const rol = u?.idRol ? rolPorId.get(u.idRol) : null;
  if (!u || !rol) return null;
  const resultados = [];
  for (const [modulo, accion, descripcion] of CRITICAS) {
    const t = await tiene(rol, modulo, accion);
    resultados.push({ prueba: descripcion, modulo, accion, acceso_permitido: t, estado: t ? "⚠️ RIESGO" : "✅ PROTEGIDO", color: t ? "danger" : "success" });
  }
  const falla = resultados.filter((r) => r.acceso_permitido).length;
  return { usuario: u.nombre, rol: rol.nombre, pruebas_criticas: CRITICAS.length, pasaron_seguridad: CRITICAS.length - falla, fallaron_seguridad: falla, resultados };
}

export async function listarUsuarios() {
  const { us, rolPorId } = await cargarBase();
  return us.filter((u) => u.estado === 1).map((u) => ({ id: u.id, nombre: u.nombre, email: u.email, rol_nombre: (u.idRol && rolPorId.get(u.idRol)?.nombre) || "Sin rol" }));
}
