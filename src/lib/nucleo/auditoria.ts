import { aLaPaz } from "@/lib/siat/tiempo";
import { and, desc, eq, gte, lt, sql, type SQL, inArray } from "drizzle-orm";
import { db } from "@/db";
import { auditoriaSistema, usuarios } from "@/db/schema";

export type FiltroAud = { id_usuario?: string | null; modulo?: string | null; accion?: string | null; tabla?: string | null; fecha_desde?: string | null; fecha_hasta?: string | null };

// Los días se cortan en hora de Bolivia (UTC-4), no en la del servidor.
const dia = (s: string, mas = 0) => new Date(new Date(s + "T00:00:00-04:00").getTime() + mas * 86_400_000);

// Lo archivado se conserva en la tabla pero no se lista, cuenta ni exporta.
const vigente = eq(auditoriaSistema.archivado, 0);

export function condiciones(f: FiltroAud): SQL | undefined {
  const w: SQL[] = [vigente];
  if (f.id_usuario) w.push(eq(auditoriaSistema.idUsuario, Number(f.id_usuario)));
  if (f.modulo) w.push(eq(auditoriaSistema.modulo, f.modulo));
  // La opción "Insertar" de la vista manda INSERT, pero las altas se guardan como CREATE.
  if (f.accion) {
    // Las vistas mandan INSERT/UPDATE/DELETE; en la base hay también las variantes en español.
    const grupos: Record<string, string[]> = { INSERT: ["INSERT", "CREATE", "CREAR"], UPDATE: ["UPDATE", "ACTUALIZAR"], DELETE: ["DELETE", "ELIMINAR", "INACTIVAR", "ARCHIVAR"] };
    w.push(grupos[f.accion] ? inArray(auditoriaSistema.accion, grupos[f.accion]) : eq(auditoriaSistema.accion, f.accion));
  }
  if (f.tabla) w.push(eq(auditoriaSistema.tabla, f.tabla));
  if (f.fecha_desde) w.push(gte(auditoriaSistema.fechaAccion, dia(f.fecha_desde)));
  if (f.fecha_hasta) w.push(lt(auditoriaSistema.fechaAccion, dia(f.fecha_hasta, 1)));
  return and(...w);
}

const cols = {
  id: auditoriaSistema.id, id_usuario: auditoriaSistema.idUsuario, modulo: auditoriaSistema.modulo, tabla: auditoriaSistema.tabla,
  registro_id: auditoriaSistema.registroId, accion: auditoriaSistema.accion, valores_anteriores: auditoriaSistema.valoresAnteriores,
  valores_nuevos: auditoriaSistema.valoresNuevos, ip_address: auditoriaSistema.ipAddress, user_agent: auditoriaSistema.userAgent,
  fecha_accion: auditoriaSistema.fechaAccion, usuario_nombre: usuarios.nombre, usuario_email: usuarios.email,
};

function conUsuario<T extends { id_usuario: number | null; usuario_nombre: string | null; usuario_email: string | null }>(r: T) {
  const { usuario_nombre, usuario_email, ...resto } = r;
  return { ...resto, valores_anteriores: jsonStr((r as never as Record<string, unknown>).valores_anteriores), valores_nuevos: jsonStr((r as never as Record<string, unknown>).valores_nuevos),
    usuario: r.id_usuario != null && usuario_nombre != null ? { id: r.id_usuario, name: usuario_nombre, nombre: usuario_nombre, email: usuario_email } : null };
}
// El original guardaba JSON como texto (longText); se devuelve igual para que la vista haga JSON.parse.
const jsonStr = (v: unknown) => (v == null ? null : typeof v === "string" ? v : JSON.stringify(v));

export async function paginar(f: FiltroAud, page: number, per: number) {
  const where = condiciones(f);
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(auditoriaSistema).where(where);
  const filas = await db.select(cols).from(auditoriaSistema).leftJoin(usuarios, eq(usuarios.id, auditoriaSistema.idUsuario))
    .where(where).orderBy(desc(auditoriaSistema.fechaAccion), desc(auditoriaSistema.id)).limit(per).offset((page - 1) * per);
  const last = Math.max(Math.ceil(n / per), 1);
  return {
    current_page: page, data: filas.map(conUsuario), per_page: per, total: n, last_page: last,
    from: filas.length ? (page - 1) * per + 1 : null, to: filas.length ? (page - 1) * per + filas.length : null,
  };
}

export async function una(id: number) {
  const [r] = await db.select(cols).from(auditoriaSistema).leftJoin(usuarios, eq(usuarios.id, auditoriaSistema.idUsuario)).where(and(eq(auditoriaSistema.id, id), vigente));
  return r ? conUsuario(r) : null;
}

export async function estadisticas() {
  const fecha = aLaPaz().toISOString().slice(0, 10);
  const hoy = dia(fecha);
  const mes = dia(fecha.slice(0, 8) + "01");
  const cuenta = async (w?: SQL) => (await db.select({ n: sql<number>`count(*)::int` }).from(auditoriaSistema).where(and(vigente, w)))[0].n;
  return {
    total_registros: await cuenta(),
    hoy: await cuenta(gte(auditoriaSistema.fechaAccion, hoy)),
    mes: await cuenta(gte(auditoriaSistema.fechaAccion, mes)),
    usuarios_activos: (await db.select({ n: sql<number>`count(distinct ${auditoriaSistema.idUsuario})::int` }).from(auditoriaSistema).where(vigente))[0].n,
    hoyDate: hoy, mesDate: mes,
  };
}
