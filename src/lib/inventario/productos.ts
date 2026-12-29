import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { productos, marca, subcategoria, categoria, accionesTerapeuticas, productoAccionTerapeutica, productoPrincipioActivo } from "@/db/schema";
import { registrarAuditoria } from "@/lib/audit";
import { HttpError, requerir } from "./acceso";
import { bool } from "./http";

const MOD = "catalogo_productos";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;
const rows = (r: unknown): Row[] => (r as { rows: Row[] }).rows ?? (r as Row[]);
// La base guarda las marcas de tiempo en UTC (sin zona): se muestran en hora de Bolivia (UTC-4).
const fecha = (v: unknown) => {
  if (!v) return "";
  const t = v instanceof Date ? v.toISOString() : String(v).trim().replace(" ", "T");
  const d = new Date(/(Z|[+-]\d\d(:?\d\d)?)$/.test(t) ? t : `${t}Z`);
  return isNaN(+d) ? String(v) : new Date(+d - 4 * 3600_000).toISOString().slice(0, 16).replace("T", " ");
};

export type FiltrosProducto = { marca?: string; categoria?: string; subcategoria?: string; forma?: string; laboratorio?: string; buscar?: string; receta_medica?: boolean; medicamento_controlado?: boolean };

/** Listado para la tabla (mismo orden de columnas que ProductController::mapearProductosParaTabla). */
export async function listarProductos(f: FiltrosProducto, sucursalId = 1) {
  const like = f.buscar ? `%${f.buscar.trim()}%` : null;
  const r = rows(await db.execute(sql`
    SELECT p.*, fm.nombre AS forma, lb.nombre AS lab, mk.nombre AS marca_n, ct.nombre AS cat_n, sb.nombre AS sub_n, um.nombre AS um_n,
      COALESCE((SELECT string_agg(a.nombre, ', ') FROM producto_accion_terapeutica pa JOIN acciones_terapeuticas a ON a.id = pa.id_accion_terapeutica WHERE pa.activo AND pa.id_producto = p.id), '') AS acciones,
      COALESCE((SELECT sum(s.cantidad_disponible) FROM stock s WHERE s.id_producto = p.id AND s.sucursal_id = ${sucursalId}), 0)::int AS stock_disp
    FROM productos p
    LEFT JOIN forma_farmaceutica fm ON fm.id = p.id_forma_farmaceutica
    LEFT JOIN laboratorios lb ON lb.id = p.id_laboratorio
    LEFT JOIN marca mk ON mk.id = p.id_marca
    LEFT JOIN subcategoria sb ON sb.id = p.id_subcategoria
    LEFT JOIN categoria ct ON ct.id = COALESCE(sb.id_categoria, p.id_categoria)
    LEFT JOIN unidad_medida um ON um.id = p.id_unidad_medida
    WHERE p."Nombre_comercial" IS NOT NULL AND p."Nombre_comercial" <> ''
      AND (${f.marca ?? null}::text IS NULL OR mk.nombre = ${f.marca ?? null})
      AND (${f.categoria ?? null}::text IS NULL OR ct.nombre = ${f.categoria ?? null})
      AND (${f.subcategoria ?? null}::text IS NULL OR sb.nombre = ${f.subcategoria ?? null})
      AND (${f.forma ?? null}::text IS NULL OR fm.nombre = ${f.forma ?? null})
      AND (${f.laboratorio ?? null}::text IS NULL OR lb.nombre = ${f.laboratorio ?? null})
      AND (${f.receta_medica ?? false} = false OR p.receta_medica = true)
      AND (${f.medicamento_controlado ?? false} = false OR p."Medicamento_controlado" = true)
      AND (${like}::text IS NULL OR p.codigo ILIKE ${like} OR p."Nombre_comercial" ILIKE ${like} OR p."Nombre_generico" ILIKE ${like}
        OR p."Cod_barrras" ILIKE ${like} OR p."Concentracion" ILIKE ${like} OR p."Presentacion" ILIKE ${like}
        OR p."Precio_compra"::text ILIKE ${like} OR p."Precio_venta"::text ILIKE ${like} OR p."Cod_nandina" ILIKE ${like}
        OR EXISTS (SELECT 1 FROM producto_accion_terapeutica pa JOIN acciones_terapeuticas a ON a.id = pa.id_accion_terapeutica WHERE pa.activo AND pa.id_producto = p.id AND a.nombre ILIKE ${like})
        OR EXISTS (SELECT 1 FROM producto_principio_activo pp JOIN principios_activos x ON x.id = pp.id_principio_activo WHERE pp.activo AND pp.id_producto = p.id AND x.nombre ILIKE ${like}))
    ORDER BY p."Nombre_comercial"`));
  const productosData = r.map((p) => [
    p.id, p.codigo ?? p.id ?? "", p.Nombre_comercial ?? "", p.Nombre_generico ?? "", p.forma ?? p.id_forma_farmaceutica ?? "",
    p.Concentracion ?? "", p.lab ?? p.id_laboratorio ?? "", p.Accion_terapeutica || p.acciones || "", p.Presentacion ?? "",
    p.registro_sanitario ?? "", p.marca_n ?? p.id_marca ?? "", p.cat_n ?? "", p.sub_n ?? "", p.um_n ?? p.id_unidad_medida ?? "",
    p.Cod_barrras ?? "", p.cod_impuestos_nacionales ?? "", p.producto_impuestos ?? "", p.codigo_actividad ?? "",
    p.Precio_compra ?? "", p.Margen_utilidad ?? "", p.Precio_venta ?? "", p.Cant_min_inventario ?? "", p.Cant_max_inventario ?? "",
    p.Control_inventario ? "SI" : "NO", p.estado ?? "", fecha(p.created_at), fecha(p.updated_at), p.stock_disp ?? 0,
  ]);
  return { success: true, productosData, total: productosData.length };
}

const TOPE_PRECIO = 99999999.99; const TOPE_ENTERO = 2147483647;
const entero = (b: Row, k: string, errores: Record<string, string[]>, etiqueta: string) => {
  const v = b[k]; if (v === undefined || v === null || v === "") return null;
  const n = Number(v);
  if (isNaN(n) || !Number.isInteger(n)) { (errores[k] ??= []).push(`${etiqueta} debe ser un número entero.`); return null; }
  if (n < 0) { (errores[k] ??= []).push(`${etiqueta} no puede ser negativo.`); return null; }
  if (n > TOPE_ENTERO) { (errores[k] ??= []).push(`${etiqueta} es demasiado grande.`); return null; }
  return n;
};
const precio = (b: Row, k: string, errores: Record<string, string[]>, etiqueta: string) => {
  const v = b[k]; if (v === undefined || v === null || v === "") return null;
  const n = Number(v);
  if (isNaN(n)) { (errores[k] ??= []).push(`${etiqueta} debe ser numérico.`); return null; }
  if (n < 0) { (errores[k] ??= []).push(`${etiqueta} no puede ser negativo.`); return null; }
  if (n > TOPE_PRECIO) { (errores[k] ??= []).push(`${etiqueta} es demasiado grande.`); return null; }
  return Math.round(n * 100) / 100;
};
const LARGOS: [string, number, string][] = [["Nombre_comercial", 255, "El nombre comercial"], ["Nombre_generico", 255, "El nombre genérico"], ["Concentracion", 255, "La concentración"],
  ["Accion_terapeutica", 255, "La acción terapéutica"], ["Presentacion", 255, "La presentación"], ["Cod_barrras", 45, "El código de barras"], ["registro_sanitario", 255, "El registro sanitario"]];
const txt = (v: unknown) => (v === undefined || v === null ? "" : String(v));
const aliasKey = (b: Row, a: string, c: string) => (b[a] !== undefined ? b[a] : b[c]);

async function validar(b: Row, actual: Row | null) {
  const e: Record<string, string[]> = {};
  const codigo = txt(b.codigo).trim();
  if (!codigo) (e.codigo ??= []).push("El campo código es obligatorio.");
  else if (codigo.length > 25) (e.codigo ??= []).push("El código no puede tener más de 25 caracteres.");
  const nombre = txt(b.Nombre_comercial).trim();
  if (!nombre) (e.Nombre_comercial ??= []).push("El campo nombre comercial es obligatorio.");
  // Largo máximo de cada columna de texto: sin esto la base responde con un error 500.
  for (const [k, max, etiqueta] of LARGOS) if (txt(b[k]).trim().length > max) (e[k] ??= []).push(`${etiqueta} no puede tener más de ${max} caracteres.`);
  const idMarca = b.id_marca ? Number(b.id_marca) : null;
  const idLab = b.id_laboratorio ? Number(b.id_laboratorio) : null;
  if (!idMarca && !idLab) { (e.id_marca ??= []).push("El campo marca es obligatorio cuando laboratorio no está presente."); (e.id_laboratorio ??= []).push("El campo laboratorio es obligatorio cuando marca no está presente."); }
  const mc = { ...b, Cantidad_minima_pedido: aliasKey(b, "Cantidad_minima_pedido", "Cant_minima_pedido"), Cantidad_maxima_inventario: aliasKey(b, "Cantidad_maxima_inventario", "Cant_max_inventario"), Cantidad_minima_inventario: aliasKey(b, "Cantidad_minima_inventario", "Cant_min_inventario"), Tiempo_sin_movimiento: aliasKey(b, "Tiempo_sin_movimiento", "tiempo_sin_movimiento") };
  const vals = {
    precioCompra: precio(mc, "Precio_compra", e, "El precio de compra"),
    precioVenta: precio(mc, "Precio_venta", e, "El precio de venta"),
    margen: precio(mc, "Margen_utilidad", e, "El margen de utilidad"),
    minPedido: entero(mc, "Cantidad_minima_pedido", e, "La cantidad mínima de pedido"),
    max: entero(mc, "Cantidad_maxima_inventario", e, "El stock máximo"),
    min: entero(mc, "Cantidad_minima_inventario", e, "El stock mínimo"),
    sinMov: entero(mc, "Tiempo_sin_movimiento", e, "El tiempo sin movimiento"),
    caducidad: entero(mc, "Alerta_caducidad_dias", e, "Los días de alerta de caducidad"),
  };
  if (vals.min !== null && vals.max !== null && vals.min > vals.max) (e.Cantidad_minima_inventario ??= []).push("El stock mínimo no puede ser mayor que el stock máximo.");
  if (idMarca && (!actual || idMarca !== actual.id_marca)) {
    const m = await db.select({ estado: marca.estado }).from(marca).where(eq(marca.id, idMarca)).limit(1);
    if (!m.length) (e.id_marca ??= []).push("La marca seleccionada no existe.");
    else if (!["ACTIVO", "1"].includes(String(m[0].estado).toUpperCase())) (e.id_marca ??= []).push("La marca seleccionada está inactiva.");
  }
  // Laboratorio, forma y unidad: no se puede asignar uno inactivo (conservar el que ya tenía sí).
  for (const [clave, tabla, etiqueta] of [["id_laboratorio", "laboratorios", "El laboratorio"], ["id_forma_farmaceutica", "forma_farmaceutica", "La forma farmacéutica"], ["id_unidad_medida", "unidad_medida", "La unidad de medida"]] as const) {
    const id = Number(b[clave] || 0);
    if (!id || (actual && id === actual[clave])) continue;
    const r = rows(await db.execute(sql`SELECT 1 FROM ${sql.identifier(tabla)} WHERE id = ${id} AND upper(coalesce(estado, 'ACTIVO')) IN ('ACTIVO','1')`));
    if (!r.length) (e[clave] ??= []).push(`${etiqueta} no existe o está inactiv${etiqueta.startsWith("La") ? "a" : "o"}.`);
  }
  const idSub = b.id_subcategoria ? Number(b.id_subcategoria) : null;
  if (idSub && (!actual || idSub !== actual.id_subcategoria)) {
    const s = (await db.select({ estado: subcategoria.estado, cat: categoria.estado }).from(subcategoria).leftJoin(categoria, eq(categoria.id, subcategoria.idCategoria)).where(eq(subcategoria.id, idSub)).limit(1))[0];
    if (!s) (e.id_subcategoria ??= []).push("La subcategoría seleccionada no existe.");
    else if (s.estado !== "ACTIVO" || s.cat !== "ACTIVO") (e.id_subcategoria ??= []).push("La subcategoría seleccionada o su categoría está inactiva.");
  }
  const idCat = b.id_categoria ? Number(b.id_categoria) : null;
  if (idCat && (!actual || idCat !== actual.id_categoria)) {
    const c = (await db.select({ estado: categoria.estado }).from(categoria).where(eq(categoria.id, idCat)).limit(1))[0];
    if (!c) (e.id_categoria ??= []).push("La categoría seleccionada no existe.");
    else if (c.estado !== "ACTIVO") (e.id_categoria ??= []).push("La categoría seleccionada está inactiva.");
  }
  // Solo se comprueba lo que cambia, para poder seguir editando los repetidos que ya existen.
  const repetido = async (col: ReturnType<typeof sql>, valor: string) =>
    rows(await db.execute(sql`SELECT id FROM productos WHERE upper(trim(${col})) = upper(${valor}) AND id <> ${actual?.id ?? 0} LIMIT 1`)).length > 0;
  const igual = (a: unknown, c: string) => txt(a).trim().toUpperCase() === c.toUpperCase();
  if (codigo && !igual(actual?.codigo, codigo) && await repetido(sql`codigo`, codigo)) (e.codigo ??= []).push("Ya existe un producto con ese código.");
  const barras = txt(b.Cod_barrras).trim();
  if (barras && !igual(actual?.cod_barras, barras) && await repetido(sql`"Cod_barrras"`, barras)) (e.Cod_barrras ??= []).push("Ya existe un producto con ese código de barras.");
  if (Object.keys(e).length) throw new HttpError(422, "Error de validación: " + Object.values(e)[0][0], { errors: e });
  return { codigo, nombre, idMarca, idLab, idCat, idSub, vals };
}

function payload(b: Row, v: Awaited<ReturnType<typeof validar>>) {
  return {
    codigo: v.codigo, nombreComercial: v.nombre, nombreGenerico: txt(b.Nombre_generico), concentracion: txt(b.Concentracion),
    accionTerapeutica: txt(b.Accion_terapeutica), presentacion: txt(b.Presentacion), codBarras: txt(b.Cod_barrras),
    registroSanitario: txt(b.registro_sanitario), codNandina: txt(b.Cod_nandina),
    precioCompra: v.vals.precioCompra?.toFixed(2), precioVenta: v.vals.precioVenta?.toFixed(2), margenUtilidad: v.vals.margen?.toFixed(2),
    cantMinimaPedido: v.vals.minPedido, cantMaxInventario: v.vals.max, cantMinInventario: v.vals.min,
    tiempoSinMovimiento: v.vals.sinMov, alertaCaducidadDias: v.vals.caducidad,
    codImpuestosNacionales: txt(b.cod_impuestos_nacionales || b.Cod_imp_nacionales) || "35270",
    productoImpuestos: txt(b.producto_impuestos) || "OTROS PRODUCTOS FARMACEUTICOS",
    codigoActividad: txt(b.codigo_actividad) || null, // sin código propio usa el de Configuraciones
    codigoProductoSin: b.codigo_producto_sin ? String(b.codigo_producto_sin) : null,
    idCategoria: v.idCat, idSubcategoria: v.idSub, idFormaFarmaceutica: b.id_forma_farmaceutica ? Number(b.id_forma_farmaceutica) : null,
    idMarca: v.idMarca, idLaboratorio: v.idLab, idUnidadMedida: b.id_unidad_medida ? Number(b.id_unidad_medida) : null,
    controlInventario: bool(b.Control_inventario), recetaMedica: bool(b.Receta_medica ?? b.receta_medica), favorito: bool(b.Favorito ?? b.favorito),
    granel: bool(b.Granel), medicamentoControlado: bool(b.Medicamento_controlado), soloCompra: bool(b.Solo_compra), mostrarEnTienda: bool(b.mostrar_en_tienda),
  };
}

/** Claves del formulario que alimentan cada columna: al editar, lo que no llega en la petición no se toca. */
const ORIGEN: Partial<Record<keyof ReturnType<typeof payload>, string[]>> = {
  nombreGenerico: ["Nombre_generico"], concentracion: ["Concentracion"], accionTerapeutica: ["Accion_terapeutica"], presentacion: ["Presentacion"],
  codBarras: ["Cod_barrras"], registroSanitario: ["registro_sanitario"], codNandina: ["Cod_nandina"], precioCompra: ["Precio_compra"], precioVenta: ["Precio_venta"],
  margenUtilidad: ["Margen_utilidad"], cantMinimaPedido: ["Cantidad_minima_pedido", "Cant_minima_pedido"], cantMaxInventario: ["Cantidad_maxima_inventario", "Cant_max_inventario"],
  cantMinInventario: ["Cantidad_minima_inventario", "Cant_min_inventario"], tiempoSinMovimiento: ["Tiempo_sin_movimiento", "tiempo_sin_movimiento"],
  alertaCaducidadDias: ["Alerta_caducidad_dias"], codImpuestosNacionales: ["cod_impuestos_nacionales", "Cod_imp_nacionales"], productoImpuestos: ["producto_impuestos"],
  codigoActividad: ["codigo_actividad"], codigoProductoSin: ["codigo_producto_sin"], idCategoria: ["id_categoria"], idSubcategoria: ["id_subcategoria"], idFormaFarmaceutica: ["id_forma_farmaceutica"],
  idUnidadMedida: ["id_unidad_medida"], controlInventario: ["Control_inventario"], recetaMedica: ["Receta_medica", "receta_medica"], favorito: ["Favorito", "favorito"],
  granel: ["Granel"], medicamentoControlado: ["Medicamento_controlado"], soloCompra: ["Solo_compra"], mostrarEnTienda: ["mostrar_en_tienda"],
};
const soloEnviados = (b: Row, datos: ReturnType<typeof payload>) => Object.fromEntries(Object.entries(datos).filter(([col]) => {
  const claves = ORIGEN[col as keyof typeof datos];
  return !claves || claves.some((k) => b[k] !== undefined);
})) as Partial<ReturnType<typeof payload>>;

/** Las relaciones no se borran: la que se quita queda inactiva y la que vuelve se reactiva. */
async function sincronizarRelaciones(id: number, b: Row) {
  if (Array.isArray(b.acciones_terapeuticas)) {
    const t = productoAccionTerapeutica;
    const ids = [...new Set((b.acciones_terapeuticas as unknown[]).map(Number).filter(Boolean))];
    const hay = await db.select().from(t).where(eq(t.idProducto, id));
    await db.update(t).set({ activo: false, updatedAt: new Date() }).where(and(eq(t.idProducto, id), eq(t.activo, true)));
    for (const x of ids) {
      const fila = hay.find((h) => h.idAccionTerapeutica === x);
      if (fila) await db.update(t).set({ activo: true, updatedAt: new Date() }).where(eq(t.id, fila.id));
      else await db.insert(t).values({ idProducto: id, idAccionTerapeutica: x });
    }
  }
  if (Array.isArray(b.principios_activos)) {
    const t = productoPrincipioActivo;
    const pa = new Map((b.principios_activos as Row[]).filter((x) => Number(x?.id)).map((x) => [Number(x.id), x.concentracion ? String(x.concentracion) : null]));
    const hay = await db.select().from(t).where(eq(t.idProducto, id));
    await db.update(t).set({ activo: false, updatedAt: new Date() }).where(and(eq(t.idProducto, id), eq(t.activo, true)));
    for (const [x, concentracion] of pa) {
      const fila = hay.find((h) => h.idPrincipioActivo === x);
      if (fila) await db.update(t).set({ activo: true, concentracion, updatedAt: new Date() }).where(eq(t.id, fila.id));
      else await db.insert(t).values({ idProducto: id, idPrincipioActivo: x, concentracion });
    }
  }
}

export async function crearProducto(b: Row, req: Request) {
  const u = await requerir(MOD, "crear");
  const v = await validar(b, null);
  const [row] = await db.insert(productos).values(payload(b, v)).returning();
  await sincronizarRelaciones(row.id, b);
  await registrarAuditoria({ idUsuario: u.id, modulo: MOD, tabla: "productos", registroId: row.id, accion: "CREAR", despues: row, req });
  return { id: row.id, message: "Producto guardado correctamente" };
}

export async function actualizarProducto(id: number, b: Row, req: Request) {
  const u = await requerir(MOD, "editar");
  const [antes] = await db.select().from(productos).where(eq(productos.id, id)).limit(1);
  if (!antes) throw new HttpError(404, "El producto no existe.");
  const v = await validar(b, { id, codigo: antes.codigo, cod_barras: antes.codBarras, id_marca: antes.idMarca, id_categoria: antes.idCategoria, id_subcategoria: antes.idSubcategoria, id_laboratorio: antes.idLaboratorio, id_forma_farmaceutica: antes.idFormaFarmaceutica, id_unidad_medida: antes.idUnidadMedida });
  const [despues] = await db.update(productos).set({ ...soloEnviados(b, payload(b, v)), updatedAt: new Date() }).where(eq(productos.id, id)).returning();
  await sincronizarRelaciones(id, b);
  await registrarAuditoria({ idUsuario: u.id, modulo: MOD, tabla: "productos", registroId: id, accion: "ACTUALIZAR", antes, despues, req });
  return { message: "Producto actualizado correctamente" };
}

export async function alternarEstadoProducto(id: number, req: Request) {
  const u = await requerir(MOD, "estado");
  const [p] = await db.select().from(productos).where(eq(productos.id, id)).limit(1);
  if (!p) throw new HttpError(404, "El producto no existe.");
  const activo = String(p.estado ?? "").trim().toUpperCase() === "ACTIVO" || p.estado === "1";
  const nuevo = activo ? "INACTIVO" : "ACTIVO";
  await db.update(productos).set({ estado: nuevo, updatedAt: new Date() }).where(eq(productos.id, id));
  await registrarAuditoria({ idUsuario: u.id, modulo: MOD, tabla: "productos", registroId: id, accion: "CAMBIAR_ESTADO", antes: { estado: p.estado }, despues: { estado: nuevo }, req });
  return { estado: nuevo, message: `Producto ${nuevo === "ACTIVO" ? "activado" : "inactivado"} correctamente` };
}

export async function detalleProducto(id: number) {
  await requerir(MOD, "ver");
  const [p] = await db.select().from(productos).where(eq(productos.id, id)).limit(1);
  if (!p) throw new HttpError(404, "Producto no encontrado");
  const acc = await db.select({ id: accionesTerapeuticas.id, nombre: accionesTerapeuticas.nombre }).from(productoAccionTerapeutica)
    .innerJoin(accionesTerapeuticas, eq(accionesTerapeuticas.id, productoAccionTerapeutica.idAccionTerapeutica)).where(and(eq(productoAccionTerapeutica.idProducto, id), eq(productoAccionTerapeutica.activo, true)));
  const pas = await db.select().from(productoPrincipioActivo).where(and(eq(productoPrincipioActivo.idProducto, id), eq(productoPrincipioActivo.activo, true)));
  return { ...p, acciones_terapeuticas_ids: acc.map((a) => a.id), principios_activos_ids: pas.map((x) => x.idPrincipioActivo), accion_terapeutica_texto: acc.map((a) => a.nombre).join(", ") };
}

export async function porCodigoBarras(codigo: string, soloTienda: boolean, parcial = false) {
  const r = rows(await db.execute(sql`SELECT * FROM productos WHERE ${parcial ? sql`"Cod_barrras" ILIKE ${"%" + codigo + "%"}` : sql`"Cod_barrras" = ${codigo}`}
    ${soloTienda ? sql`AND mostrar_en_tienda = true` : sql``} ${parcial ? sql`LIMIT 10` : sql``}`));
  return r;
}

export async function busquedaDinamica(q: string, campo: string, soloTienda: boolean, sucursalId = 1) {
  const like = `%${q}%`;
  const col = campo === "codigo" ? sql`p.codigo` : campo === "generico" ? sql`p."Nombre_generico"` : sql`p."Nombre_comercial"`;
  const r = rows(await db.execute(sql`
    SELECT p.id, p.codigo, p."Nombre_comercial", p."Precio_compra", p."Precio_venta", p."Cod_barrras", COALESCE(m.nombre, '') AS marca_nombre,
      COALESCE((SELECT sum(s.cantidad_disponible) FROM stock s WHERE s.id_producto = p.id AND s.sucursal_id = ${sucursalId}), 0)::int AS existencia,
      COALESCE((SELECT min(l.fecha_vencimiento)::text FROM lotes_medicamentos l WHERE l.id_producto = p.id AND l.cantidad_actual > 0 AND l.estado = 'ACTIVO' AND l.sucursal_id = ${sucursalId}), '') AS vencimiento
    FROM productos p LEFT JOIN marca m ON m.id = p.id_marca
    WHERE (${q === ""} OR ${col} ILIKE ${like}) ${soloTienda ? sql`AND p.mostrar_en_tienda = true` : sql``}
    ORDER BY p."Nombre_comercial" LIMIT 20`));
  return r.map((p) => ({
    id: p.id, codigo: p.codigo, Nombre_comercial: p.Nombre_comercial, nombre_comercial: p.Nombre_comercial, marca_nombre: p.marca_nombre,
    Precio_compra: p.Precio_compra ?? 0, precio_compra: p.Precio_compra ?? 0, Precio_venta: p.Precio_venta ?? 0, precio_venta: p.Precio_venta ?? 0,
    existencia: p.existencia, existencia_total: p.existencia, vencimiento: p.vencimiento, Cod_barrras: p.Cod_barrras ?? "",
  }));
}

export async function crearAccionTerapeutica(nombre: string) {
  await requerir(MOD, "crear");
  const n = nombre.trim();
  if (!n) throw new HttpError(422, "El campo nombre es obligatorio.");
  const ex = await db.select().from(accionesTerapeuticas).where(eq(accionesTerapeuticas.nombre, n)).limit(1);
  if (ex.length) return ex[0];
  const [row] = await db.insert(accionesTerapeuticas).values({ nombre: n }).returning();
  return row;
}

void inArray;
