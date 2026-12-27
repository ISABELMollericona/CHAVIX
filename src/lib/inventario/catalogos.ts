import { and, asc, eq, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import { categoria, subcategoria, marca, laboratorios, formaFarmaceutica, unidadMedida } from "@/db/schema";
import { registrarAuditoria } from "@/lib/audit";
import { HttpError, requerir } from "./acceso";
import { bool } from "./http";

/**
 * CRUD genérico de catálogos (Categoria, Subcategoria, Marca, Laboratorio, Forma farmacéutica, Unidad de medida).
 * Reproduce los controladores originales: mismos permisos y mensajes.
 * Nada se elimina: todos los catálogos se inactivan/activan con la columna ESTADO.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;
export type Tipo = "categoria" | "subcategoria" | "marca" | "laboratorio" | "formafarmaceutica" | "unidadmedida";

type Cfg = {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  tabla: any; nombreTabla: string; modulo: string; etiqueta: string; articulo: string; max: number;
  permisos: { ver?: string; crear: string; editar: string; eliminar: string };
};

const CFG: Record<Tipo, Cfg> = {
  categoria: { tabla: categoria, nombreTabla: "categoria", modulo: "catalogo_categorias", etiqueta: "categoría", articulo: "una", max: 100, permisos: { crear: "crear", editar: "editar", eliminar: "eliminar" } },
  subcategoria: { tabla: subcategoria, nombreTabla: "subcategoria", modulo: "catalogo_subcategorias", etiqueta: "subcategoría", articulo: "una", max: 100, permisos: { crear: "crear", editar: "editar", eliminar: "estado" } },
  marca: { tabla: marca, nombreTabla: "marca", modulo: "catalogo_marcas", etiqueta: "marca", articulo: "una", max: 100, permisos: { crear: "crear", editar: "editar", eliminar: "eliminar" } },
  laboratorio: { tabla: laboratorios, nombreTabla: "laboratorios", modulo: "catalogo_laboratorios", etiqueta: "laboratorio", articulo: "un", max: 100, permisos: { ver: "ver", crear: "crear", editar: "editar", eliminar: "eliminar" } },
  formafarmaceutica: { tabla: formaFarmaceutica, nombreTabla: "forma_farmaceutica", modulo: "catalogo_formas_farmaceuticas", etiqueta: "forma farmacéutica", articulo: "una", max: 100, permisos: { ver: "ver", crear: "crear", editar: "editar", eliminar: "eliminar" } },
  unidadmedida: { tabla: unidadMedida, nombreTabla: "unidad_medida", modulo: "sistema_unidades_medida", etiqueta: "unidad de medida", articulo: "una", max: 50, permisos: { crear: "crear", editar: "editar", eliminar: "estado" } },
};

export const tipoValido = (t: string): t is Tipo => t in CFG;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const esActivo = (e: unknown) => ["ACTIVO", "1"].includes(String(e ?? "").trim().toUpperCase());
const estadoNorm = (v: unknown) => (esActivo(v) ? "ACTIVO" : "INACTIVO");
const conDetalle = (t: Tipo) => t === "categoria" || t === "subcategoria" || t === "marca";
/** Texto opcional: vacío → null; más largo que la columna → 422 (antes reventaba con un 500). */
function opcional(v: unknown, campo: string, max: number) {
  const s = String(v ?? "").trim();
  if (s.length > max) throw new HttpError(422, `El campo ${campo} no debe ser mayor a ${max} caracteres.`);
  return s || null;
}
/** Nombre repetido sin contar mayúsculas ni espacios de los extremos (como el `unique` del sistema original en MySQL). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const mismoNombre = (columna: any, nombre: string) => sql`lower(trim(${columna})) = lower(${nombre})`;
const err422 = (message: string, error?: string) => new HttpError(422, message, error ? { error } : undefined);

export async function listar(tipo: Tipo, query: URLSearchParams) {
  const c = CFG[tipo];
  if (c.permisos.ver) await requerir(c.modulo, c.permisos.ver);
  else await requerir(c.modulo, "ver");
  if (tipo === "subcategoria") {
    const idCat = Number(query.get("id_categoria") ?? query.get("categoria_id") ?? 0);
    const rows = await db.select().from(subcategoria).where(idCat ? eq(subcategoria.idCategoria, idCat) : undefined).orderBy(asc(subcategoria.nombre));
    return rows.filter((r) => !(query.get("solo_activas") && r.estado !== "ACTIVO" && r.id !== Number(query.get("incluir") ?? 0)));
  }
  // El código SIAT es texto: se ordena como número (4, 5, 6… 100) y las unidades sin código al final.
  if (tipo === "unidadmedida") {
    const um = await db.select().from(unidadMedida).orderBy(asc(unidadMedida.nombre));
    const cod = (v: string | null) => Number(v) || Number.MAX_SAFE_INTEGER;
    return um.sort((a, b) => cod(a.codigoSiat) - cod(b.codigoSiat));
  }
  return db.select().from(c.tabla).orderBy(asc(c.tabla.nombre));
}

export async function crear(tipo: Tipo, body: Record<string, unknown>, req: Request) {
  const c = CFG[tipo];
  const u = await requerir(c.modulo, c.permisos.crear);
  const nombre = String(body.nombre ?? "").trim();
  if (!nombre) throw new HttpError(422, "El campo nombre es obligatorio.");
  if (nombre.length > c.max) throw new HttpError(422, `El campo nombre no debe ser mayor a ${c.max} caracteres.`);

  let idCategoria = 0;
  if (tipo === "subcategoria") {
    idCategoria = Number(body.id_categoria ?? body.categoria_id ?? 0);
    if (!idCategoria) throw new HttpError(422, "Debes seleccionar la categoría de la subcategoría.");
    const cat = await db.select().from(categoria).where(and(eq(categoria.id, idCategoria), eq(categoria.estado, "ACTIVO"))).limit(1);
    if (!cat.length) throw new HttpError(422, "La categoría seleccionada no existe o está inactiva.");
  }
  const dup = tipo === "subcategoria"
    ? await db.select({ id: subcategoria.id }).from(subcategoria).where(and(mismoNombre(subcategoria.nombre, nombre), eq(subcategoria.idCategoria, idCategoria))).limit(1)
    : await db.select({ id: c.tabla.id }).from(c.tabla).where(mismoNombre(c.tabla.nombre, nombre)).limit(1);
  if (dup.length) {
    const msg = tipo === "subcategoria"
      ? { m: "Ya existe una subcategoría con ese nombre en esta categoría", e: `Ya existe una subcategoría con el nombre "${nombre}" en esta categoría` }
      : { m: `Ya existe ${c.articulo} ${c.etiqueta} con ese nombre`, e: `Ya existe ${c.articulo} ${c.etiqueta} con el nombre "${nombre}"` };
    throw err422(msg.m, msg.e);
  }

  const valores: Record<string, unknown> = { nombre, estado: estadoNorm(body.estado ?? "ACTIVO") };
  if (conDetalle(tipo)) {
    if (body.mostrar_en_tienda === "") throw new HttpError(422, "El campo mostrar en tienda es obligatorio.");
    valores.descripcion = opcional(body.descripcion, "descripción", 255);
    valores.mostrarEnTienda = body.mostrar_en_tienda === undefined ? true : bool(body.mostrar_en_tienda);
  }
  if (tipo === "subcategoria") valores.idCategoria = idCategoria;
  if (tipo === "unidadmedida") {
    valores.abreviatura = opcional(body.abreviatura, "abreviatura", 10);
    valores.creadoPor = u.nombre || "SISTEMA";
    valores.fechaCreacion = new Date();
  }
  const [row] = (await db.insert(c.tabla).values(valores).returning()) as Row[];
  await registrarAuditoria({ idUsuario: u.id, modulo: c.modulo, tabla: c.nombreTabla, registroId: row.id, accion: "CREAR", despues: row, req });
  return { id: row.id as number, nombre: row.nombre as string, message: `${cap(c.etiqueta)} ${tipo === "marca" || tipo === "laboratorio" ? "creado" : "creada"} correctamente`.replace("Marca creado", "Marca creada").replace("Laboratorio creada", "Laboratorio creado") };
}

export async function actualizar(tipo: Tipo, id: number, body: Record<string, unknown>, req: Request) {
  const c = CFG[tipo];
  const u = await requerir(c.modulo, c.permisos.editar);
  const [antes] = (await db.select().from(c.tabla).where(eq(c.tabla.id, id)).limit(1)) as Row[];
  if (!antes) throw new HttpError(404, `${cap(c.articulo === "un" ? "El" : "La")} ${c.etiqueta} no existe.`);
  const nombre = String(body.nombre ?? "").trim();
  if (!nombre) throw new HttpError(422, "El campo nombre es obligatorio.");
  if (nombre.length > c.max) throw new HttpError(422, `El campo nombre no debe ser mayor a ${c.max} caracteres.`);

  // Lo que no llega en la petición no se toca.
  const valores: Record<string, unknown> = { nombre };
  if (body.estado !== undefined) {
    if (!["0", "1", "ACTIVO", "INACTIVO"].includes(String(body.estado))) throw new HttpError(422, "El estado seleccionado no es válido.");
    valores.estado = estadoNorm(body.estado);
  }
  if (conDetalle(tipo)) {
    if (body.descripcion !== undefined) valores.descripcion = opcional(body.descripcion, "descripción", 255);
    if (body.mostrar_en_tienda === "") throw new HttpError(422, "El campo mostrar en tienda es obligatorio.");
    if (body.mostrar_en_tienda !== undefined) valores.mostrarEnTienda = bool(body.mostrar_en_tienda);
  }
  if (tipo === "subcategoria") {
    const idCat = Number(body.id_categoria ?? 0);
    const cat = await db.select().from(categoria).where(eq(categoria.id, idCat)).limit(1);
    if (!idCat) throw new HttpError(422, "Debes seleccionar la categoría de la subcategoría.");
    if (!cat.length || (idCat !== antes.idCategoria && cat[0].estado !== "ACTIVO")) throw new HttpError(422, "La categoría seleccionada no existe o está inactiva.");
    valores.idCategoria = idCat;
  }
  // El nombre repetido solo se comprueba si cambia el nombre o la categoría (hay repetidos antiguos).
  if (nombre.toLowerCase() !== String(antes.nombre).trim().toLowerCase() || (tipo === "subcategoria" && valores.idCategoria !== antes.idCategoria)) {
    const igual = tipo === "subcategoria" ? and(mismoNombre(subcategoria.nombre, nombre), eq(subcategoria.idCategoria, valores.idCategoria as number)) : mismoNombre(c.tabla.nombre, nombre);
    const dup = await db.select({ id: c.tabla.id }).from(c.tabla).where(and(igual, ne(c.tabla.id, id))).limit(1);
    if (dup.length) throw err422(`Ya existe ${c.articulo} ${c.etiqueta} con ese nombre`);
  }
  if (tipo === "unidadmedida") {
    if (body.abreviatura !== undefined) valores.abreviatura = opcional(body.abreviatura, "abreviatura", 10);
    valores.actualizadoPor = u.nombre || "SISTEMA";
  }
  const [despues] = (await db.update(c.tabla).set(valores).where(eq(c.tabla.id, id)).returning()) as Row[];
  await registrarAuditoria({ idUsuario: u.id, modulo: c.modulo, tabla: c.nombreTabla, registroId: id, accion: "ACTUALIZAR", antes, despues, req });
  const fem = c.articulo === "una";
  return { message: `${cap(c.etiqueta)} ${fem ? "actualizada" : "actualizado"} correctamente` };
}

/** Activa o inactiva. Los productos que ya usan el registro lo conservan. */
export async function alternarEstado(tipo: Tipo, id: number, req: Request) {
  const c = CFG[tipo];
  const u = await requerir(c.modulo, c.permisos.eliminar);
  const [antes] = (await db.select().from(c.tabla).where(eq(c.tabla.id, id)).limit(1)) as Row[];
  if (!antes) throw new HttpError(404, `${cap(c.articulo === "un" ? "El" : "La")} ${c.etiqueta} no existe.`);
  const nuevo = esActivo(antes.estado ?? "ACTIVO") ? "INACTIVO" : "ACTIVO";
  await db.update(c.tabla).set({ estado: nuevo }).where(eq(c.tabla.id, id));
  await registrarAuditoria({ idUsuario: u.id, modulo: c.modulo, tabla: c.nombreTabla, registroId: id, accion: "CAMBIAR_ESTADO", antes: { estado: antes.estado }, despues: { estado: nuevo }, req });
  const verbo = nuevo === "ACTIVO" ? "activad" : "inactivad";
  return { estado: nuevo, message: `${cap(c.etiqueta)} ${verbo}${c.articulo === "un" ? "o" : "a"} correctamente` };
}
