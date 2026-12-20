import { and, asc, eq, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import { categoria, subcategoria, marca, laboratorios, formaFarmaceutica, unidadMedida, productos } from "@/db/schema";
import { registrarAuditoria } from "@/lib/audit";
import { HttpError, requerir } from "./acceso";
import { bool } from "./http";

/**
 * CRUD genérico de catálogos (Categoria, Subcategoria, Marca, Laboratorio, Forma farmacéutica, Unidad de medida).
 * Reproduce los controladores originales: mismos permisos, mismos mensajes y la misma
 * semántica de DELETE (alterna ACTIVO/INACTIVO, excepto laboratorio y forma farmacéutica que eliminan).
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;
export type Tipo = "categoria" | "subcategoria" | "marca" | "laboratorio" | "formafarmaceutica" | "unidadmedida";

type Cfg = {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  tabla: any; nombreTabla: string; modulo: string; etiqueta: string; articulo: string; max: number;
  permisos: { ver?: string; crear: string; editar: string; eliminar: string };
  alterna: boolean; // true: DELETE alterna estado; false: elimina
  conEstado: boolean;
};

const CFG: Record<Tipo, Cfg> = {
  categoria: { tabla: categoria, nombreTabla: "categoria", modulo: "catalogo_categorias", etiqueta: "categoría", articulo: "una", max: 100, permisos: { crear: "crear", editar: "editar", eliminar: "eliminar" }, alterna: true, conEstado: true },
  subcategoria: { tabla: subcategoria, nombreTabla: "subcategoria", modulo: "catalogo_subcategorias", etiqueta: "subcategoría", articulo: "una", max: 100, permisos: { crear: "crear", editar: "editar", eliminar: "estado" }, alterna: true, conEstado: true },
  marca: { tabla: marca, nombreTabla: "marca", modulo: "catalogo_marcas", etiqueta: "marca", articulo: "una", max: 100, permisos: { crear: "crear", editar: "editar", eliminar: "eliminar" }, alterna: true, conEstado: true },
  laboratorio: { tabla: laboratorios, nombreTabla: "laboratorios", modulo: "catalogo_laboratorios", etiqueta: "laboratorio", articulo: "un", max: 100, permisos: { ver: "ver", crear: "crear", editar: "editar", eliminar: "eliminar" }, alterna: false, conEstado: false },
  formafarmaceutica: { tabla: formaFarmaceutica, nombreTabla: "forma_farmaceutica", modulo: "catalogo_formas_farmaceuticas", etiqueta: "forma farmacéutica", articulo: "una", max: 100, permisos: { ver: "ver", crear: "crear", editar: "editar", eliminar: "eliminar" }, alterna: false, conEstado: false },
  unidadmedida: { tabla: unidadMedida, nombreTabla: "unidad_medida", modulo: "sistema_unidades_medida", etiqueta: "unidad de medida", articulo: "una", max: 50, permisos: { crear: "crear", editar: "editar", eliminar: "estado" }, alterna: true, conEstado: true },
};

export const tipoValido = (t: string): t is Tipo => t in CFG;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const esActivo = (e: unknown) => ["ACTIVO", "1"].includes(String(e ?? "").trim().toUpperCase());
const estadoNorm = (v: unknown) => (esActivo(v) ? "ACTIVO" : "INACTIVO");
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
  if (tipo === "unidadmedida") return db.select().from(unidadMedida).orderBy(asc(unidadMedida.codigoSiat), asc(unidadMedida.nombre));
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
    ? await db.select({ id: subcategoria.id }).from(subcategoria).where(and(eq(subcategoria.nombre, nombre), eq(subcategoria.idCategoria, idCategoria))).limit(1)
    : await db.select({ id: c.tabla.id }).from(c.tabla).where(eq(c.tabla.nombre, nombre)).limit(1);
  if (dup.length) {
    const msg = tipo === "subcategoria"
      ? { m: "Ya existe una subcategoría con ese nombre en esta categoría", e: `Ya existe una subcategoría con el nombre "${nombre}" en esta categoría` }
      : { m: `Ya existe ${c.articulo} ${c.etiqueta} con ese nombre`, e: `Ya existe ${c.articulo} ${c.etiqueta} con el nombre "${nombre}"` };
    throw err422(msg.m, msg.e);
  }

  const valores: Record<string, unknown> = { nombre };
  if (tipo !== "laboratorio" && tipo !== "formafarmaceutica" && tipo !== "unidadmedida") {
    valores.descripcion = body.descripcion ? String(body.descripcion) : null;
    valores.mostrarEnTienda = body.mostrar_en_tienda === undefined ? true : bool(body.mostrar_en_tienda);
    valores.estado = tipo === "marca" ? estadoNorm(body.estado ?? "ACTIVO") : String(body.estado ?? "ACTIVO");
  }
  if (tipo === "subcategoria") valores.idCategoria = idCategoria;
  if (tipo === "unidadmedida") {
    valores.abreviatura = body.abreviatura ? String(body.abreviatura) : null;
    valores.estado = String(body.estado ?? "ACTIVO");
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

  const valores: Record<string, unknown> = { nombre };
  if (tipo === "categoria" || tipo === "subcategoria" || tipo === "marca") {
    valores.descripcion = body.descripcion ? String(body.descripcion) : null;
    valores.mostrarEnTienda = bool(body.mostrar_en_tienda);
    if (tipo === "marca") {
      if (body.mostrar_en_tienda === undefined || body.mostrar_en_tienda === "") throw new HttpError(422, "El campo mostrar en tienda es obligatorio.");
      if (!["0", "1", "ACTIVO", "INACTIVO"].includes(String(body.estado))) throw new HttpError(422, "El estado seleccionado no es válido.");
      valores.estado = estadoNorm(body.estado);
    } else valores.estado = String(body.estado ?? "ACTIVO");
  }
  if (tipo === "subcategoria") {
    const idCat = Number(body.id_categoria ?? 0);
    const cat = await db.select().from(categoria).where(eq(categoria.id, idCat)).limit(1);
    if (!idCat) throw new HttpError(422, "Debes seleccionar la categoría de la subcategoría.");
    if (!cat.length || (idCat !== antes.idCategoria && cat[0].estado !== "ACTIVO")) throw new HttpError(422, "La categoría seleccionada no existe o está inactiva.");
    valores.idCategoria = idCat;
  }
  if (tipo === "unidadmedida") {
    valores.abreviatura = body.abreviatura ? String(body.abreviatura) : null;
    valores.estado = String(body.estado ?? "ACTIVO");
    valores.actualizadoPor = u.nombre || "SISTEMA";
  }
  const [despues] = (await db.update(c.tabla).set(valores).where(eq(c.tabla.id, id)).returning()) as Row[];
  await registrarAuditoria({ idUsuario: u.id, modulo: c.modulo, tabla: c.nombreTabla, registroId: id, accion: "ACTUALIZAR", antes, despues, req });
  const fem = c.articulo === "una";
  return { message: `${cap(c.etiqueta)} ${fem ? "actualizada" : "actualizado"} correctamente` };
}

export async function eliminarOAlternar(tipo: Tipo, id: number, req: Request) {
  const c = CFG[tipo];
  const u = await requerir(c.modulo, c.permisos.eliminar);
  const [antes] = (await db.select().from(c.tabla).where(eq(c.tabla.id, id)).limit(1)) as Row[];
  if (!antes) throw new HttpError(404, `${cap(c.articulo === "un" ? "El" : "La")} ${c.etiqueta} no existe.`);
  if (c.alterna) {
    const activo = esActivo(antes.estado);
    const nuevo = activo ? "INACTIVO" : "ACTIVO";
    await db.update(c.tabla).set({ estado: nuevo }).where(eq(c.tabla.id, id));
    await registrarAuditoria({ idUsuario: u.id, modulo: c.modulo, tabla: c.nombreTabla, registroId: id, accion: "CAMBIAR_ESTADO", antes: { estado: antes.estado }, despues: { estado: nuevo }, req });
    return { estado: nuevo, message: `${cap(c.etiqueta)} ${nuevo === "ACTIVO" ? "activada" : "desactivada"} correctamente`.replace("Marca activada", "Marca activada").replace("Unidad de medida activada", "Unidad activada").replace("Unidad de medida desactivada", "Unidad desactivada") };
  }
  const col = tipo === "laboratorio" ? productos.idLaboratorio : productos.idFormaFarmaceutica;
  const uso = await db.select({ n: sql<number>`count(*)::int` }).from(productos).where(eq(col, id));
  if (uso[0].n > 0) throw new HttpError(422, `No se puede eliminar: hay productos que usan ${tipo === "laboratorio" ? "este laboratorio" : "esta forma farmacéutica"}.`);
  await db.delete(c.tabla).where(eq(c.tabla.id, id));
  await registrarAuditoria({ idUsuario: u.id, modulo: c.modulo, tabla: c.nombreTabla, registroId: id, accion: "ELIMINAR", antes });
  return { message: `${cap(c.etiqueta)} ${tipo === "laboratorio" ? "eliminado" : "eliminada"} correctamente` };
}

void ne;
