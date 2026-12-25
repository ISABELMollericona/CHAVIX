import { sql, type SQL } from "drizzle-orm";
import { and, eq, ne } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { db } from "@/db";
import { usuarios, dispositivosMoviles, sucursalUsuario } from "@/db/schema";
import { filas, N } from "@/lib/reportes/q";
import { registrarAuditoria } from "@/lib/audit";
import { multisucursalHabilitado } from "@/lib/nucleo/sucursales-modo";
import {
  json, msg, ipDe, emitirToken, revocarToken, bearer, limiteExcedido, limiteGolpe, limiteLimpiar, limitar, dispositivoAutorizado,
  estadoDispositivo, idValido, solicitarActivacion, activarDispositivo, aprobarDispositivo, registroDispositivo, huella, enviarCodigo,
  verificarCodigo, banderaSet, banderaSegundos, destinoEnmascarado,
} from "./base";
import type { UsuarioMovil } from "./permisos";

export type Ctx = { req: Request; url: URL; p: string[]; usuario: UsuarioMovil; can: (s: string, a?: string) => boolean };
export type CtxPub = { req: Request; url: URL; p: string[] };

const VERSION_API = "1.0.0";
const body = async (req: Request): Promise<Record<string, any>> => { try { return (await req.json()) ?? {}; } catch { return {}; } }; // eslint-disable-line @typescript-eslint/no-explicit-any
const like = (q: string) => `%${q}%`;
const nombreProducto = (n: string, c?: string | null) => (c && !n.includes(c) ? `${n} ${c}` : n);
const pag = (url: URL) => Math.max(1, Number(url.searchParams.get("page") ?? 1) || 1);
const nombreUsuario = (u: UsuarioMovil) => `${u.nombre} ${u.apellidos ?? ""}`.trim();
const datosUsuario = (u: UsuarioMovil) => ({ id: u.id, nombre: nombreUsuario(u), rol: u.rolNombre });

/** Equivale al scope deSucursal(): con multisucursal activo, solo las sucursales asignadas al usuario. */
async function sucFiltro(uid: number, col: string): Promise<SQL> {
  if (!(await multisucursalHabilitado())) return sql``;
  const r = await db.select({ s: sucursalUsuario.sucursalId }).from(sucursalUsuario).where(sql`${sucursalUsuario.usuarioId} = ${uid} AND ${sucursalUsuario.activo}`);
  if (!r.length) return sql``;
  return sql` AND ${sql.raw(col)} IN (${sql.join(r.map((x) => sql`${x.s}`), sql`, `)})`;
}
const stockSub = (f: SQL) => sql`(SELECT id_producto, SUM(stock_total)::int AS stock_total, SUM(cantidad_disponible)::int AS cantidad_disponible FROM stock WHERE true ${f} GROUP BY id_producto)`;

// ───────────── Públicas ─────────────
export const version = async () => json({ api: VERSION_API, hora: new Date().toISOString() });

export async function login({ req }: CtxPub) {
  const b = await body(req);
  const usuario = String(b.usuario ?? "");
  const esEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(usuario);
  const clave = `movil-login|${usuario.toLowerCase()}|${ipDe(req)}`;
  const espera = await limiteExcedido(clave, 5);
  if (espera) return msg(`Demasiados intentos. Espere ${espera} s.`, 429);
  const [u] = usuario ? await db.select().from(usuarios).where(esEmail ? eq(usuarios.email, usuario) : eq(usuarios.nombre, usuario)).limit(1) : [];
  if (!u || !(await bcrypt.compare(String(b.password ?? ""), u.password.replace(/^\$2y\$/, "$2a$")))) {
    await limiteGolpe(clave, 60);
    return msg("Usuario o contraseña incorrectos.", 401);
  }
  if (u.estado === 0) return msg("Cuenta desactivada. Contacte al administrador.", 403);
  await limiteLimpiar(clave);
  const dev = await dispositivoAutorizado(req.headers.get("x-device-id"), u.nombre);
  if (!dev.ok) return json({ ok: false, code: dev.code, message: dev.message }, 403);
  const token = await emitirToken(u.id);
  const { getPermisosDeUsuario } = await import("./permisos");
  const pu = await getPermisosDeUsuario(u.id);
  return json({ ok: true, token, usuario: datosUsuario(pu!.usuario) });
}

export async function logout({ req }: Ctx) { await revocarToken(bearer(req)); return json({ ok: true }); }
export async function me({ usuario }: Ctx) { return json({ ok: true, usuario: datosUsuario(usuario) }); }

// ───────────── Dispositivos ─────────────
const infoDe = async (req: Request) => {
  const i = ((await body(req)).info ?? {}) as Record<string, unknown>;
  return { nombre: String(i.nombre ?? "").trim().slice(0, 120), plataforma: String(i.plataforma ?? "").trim().slice(0, 80), user_agent: (req.headers.get("user-agent") ?? "").slice(0, 255) };
};
export async function dispositivoEstado({ req }: CtxPub) {
  const id = req.headers.get("x-device-id") ?? String((await body(req)).device_id ?? "");
  if (!idValido(id)) return msg("Identificación de dispositivo inválida.", 422);
  return json({ ok: true, ...(await estadoDispositivo(id)) });
}
export async function dispositivoSolicitar({ req }: CtxPub) {
  const lim = await limitar(req, "solicitar", 8); if (lim) return lim;
  const r = await solicitarActivacion(req.headers.get("x-device-id") ?? "", await infoDe(req), ipDe(req));
  return json({ ok: r.ok, message: r.mensaje, ...("espera" in r && r.espera ? { espera: r.espera } : {}) }, r.ok ? 200 : 422);
}
export async function dispositivoActivar({ req }: CtxPub) {
  const lim = await limitar(req, "activar", 15); if (lim) return lim;
  const codigo = String((await body(req)).codigo ?? "");
  if (!codigo || codigo.length > 12) return json({ message: "The codigo field is required.", errors: { codigo: ["The codigo field is required."] } }, 422);
  const r = await activarDispositivo(req.headers.get("x-device-id") ?? "", codigo, await infoDe(req), ipDe(req));
  return json({ ok: r.ok, message: r.mensaje }, r.ok ? 200 : 422);
}
const soloAdmin = (c: Ctx) => (c.usuario.esAdmin ? null : msg("Solo un administrador puede hacer esto.", 403));
export async function dispositivoMio(c: Ctx) {
  return json({ ok: true, ...(await estadoDispositivo(c.req.headers.get("x-device-id") ?? "")), es_admin: c.usuario.esAdmin });
}
export async function dispositivos(c: Ctx) {
  const no = soloAdmin(c); if (no) return no;
  const d = await db.select().from(dispositivosMoviles).where(ne(dispositivosMoviles.estado, "INACTIVO")).orderBy(sql`ultimo_acceso DESC NULLS LAST`);
  return json({ ok: true, max: Number(process.env.LICENCIA_MOVIL_MAX ?? 5) || 5, dispositivos: d.map((x) => ({
    id: x.id, codigo: x.codigo, nombre: x.nombre, plataforma: x.plataforma, estado: x.estado, ip: x.ip, ultimo_usuario: x.ultimoUsuario,
    activado_en: x.activadoEn, ultimo_acceso: x.ultimoAcceso, licencia_ok: x.licenciaOk, licencia_msg: x.licenciaMsg })) });
}
export async function dispositivoAccion(c: Ctx) {
  const no = soloAdmin(c); if (no) return no;
  const id = Number(c.p[0]), accion = c.p[1];
  const propio = await registroDispositivo(c.req.headers.get("x-device-id") ?? "");
  if (propio && propio.id === id && ["bloquear", "inactivar"].includes(accion)) return msg("No puede bloquear ni inactivar el dispositivo que está usando ahora.", 422);
  const [d] = await db.select().from(dispositivosMoviles).where(and(eq(dispositivosMoviles.id, id), ne(dispositivosMoviles.estado, "INACTIVO")));
  let r: { ok: boolean; mensaje: string };
  if (accion === "aprobar") r = await aprobarDispositivo(id);
  else if (!d) r = { ok: false, mensaje: "Dispositivo no encontrado." };
  else if (accion === "inactivar") { await db.update(dispositivosMoviles).set({ estado: "INACTIVO", updatedAt: new Date() }).where(eq(dispositivosMoviles.id, id)); r = { ok: true, mensaje: "Dispositivo inactivado." }; }
  else { await db.update(dispositivosMoviles).set({ estado: accion === "bloquear" ? "BLOQUEADO" : "ACTIVO", updatedAt: new Date() }).where(eq(dispositivosMoviles.id, id)); r = { ok: true, mensaje: "Listo." }; }
  if (r.ok || d) await registrarAuditoria({ idUsuario: c.usuario.id, modulo: "movil", tabla: "dispositivos_moviles", registroId: id, accion: `DISPOSITIVO_${accion.toUpperCase()}`, antes: d, despues: { accion }, req: c.req });
  return json({ ok: r.ok, message: r.mensaje }, r.ok ? 200 : accion === "aprobar" ? 422 : 404);
}

// ───────────── Base de datos (en Neon/Vercel el cambio de motor no aplica) ─────────────
export async function bdEstado(c: Ctx) {
  const no = soloAdmin(c); if (no) return no;
  return json({ ok: true, actual: { motor: "pgsql", gestionado: true, descripcion: "Neon (Postgres) gestionado por variable de entorno DATABASE_URL" }, motores: [], desbloqueado: await banderaSegundos(`movil:bd:${c.usuario.id}`), destino_codigo: destinoEnmascarado(), respaldos: 0 });
}
export async function bdCodigo(c: Ctx) {
  const no = soloAdmin(c); if (no) return no;
  const k = `movil-bd-codigo:${ipDe(c.req)}${c.usuario.id}`;
  if (await limiteExcedido(k, 6)) return msg("Demasiadas solicitudes. Espere unos minutos.", 429);
  await limiteGolpe(k, 600);
  const r = await enviarCodigo("bd", String(c.usuario.id), "Código para cambiar la base de datos", `<p>Habilita por unos minutos el cambio de la <b>base de datos</b> de CHAVIX desde la app móvil.</p><p>Usuario: <b>${c.usuario.nombre}</b></p>`, ipDe(c.req));
  return json({ ok: r.ok, message: r.mensaje, ...(r.espera ? { espera: r.espera } : {}) }, r.ok ? 200 : 422);
}
export async function bdVerificar(c: Ctx) {
  const no = soloAdmin(c); if (no) return no;
  const k = `movil-bd-verificar:${ipDe(c.req)}${c.usuario.id}`;
  if (await limiteExcedido(k, 15)) return msg("Demasiadas solicitudes. Espere unos minutos.", 429);
  await limiteGolpe(k, 600);
  const codigo = String((await body(c.req)).codigo ?? "");
  if (!codigo) return json({ message: "The codigo field is required.", errors: { codigo: ["The codigo field is required."] } }, 422);
  const r = await verificarCodigo("bd", String(c.usuario.id), codigo);
  if (!r.ok) return msg(r.mensaje, 422);
  const seg = (Number(process.env.MOVIL_BD_DESBLOQUEO ?? 15) || 15) * 60;
  await banderaSet(`movil:bd:${c.usuario.id}`, seg);
  await registrarAuditoria({ idUsuario: c.usuario.id, modulo: "movil", tabla: "config_bd", accion: "BD_DESBLOQUEO", req: c.req });
  return json({ ok: true, message: `Cambios habilitados por ${Math.floor(seg / 60)} minutos.`, segundos: seg });
}
export async function bdBloquear(c: Ctx) {
  const no = soloAdmin(c); if (no) return no;
  await banderaSet(`movil:bd:${c.usuario.id}`, 0);
  return json({ ok: true, message: "Cambios bloqueados de nuevo." });
}
/** probar / aplicar / revertir: el motor lo fija DATABASE_URL en Vercel; no se puede cambiar en caliente. */
export async function bdNoAplica(c: Ctx) {
  const no = soloAdmin(c); if (no) return no;
  if ((await banderaSegundos(`movil:bd:${c.usuario.id}`)) <= 0) return json({ ok: false, code: "BD_BLOQUEADA", message: "Primero habilite los cambios con el código de 6 dígitos que llega al correo." }, 403);
  return msg("La base de datos (Neon) se configura con la variable DATABASE_URL en Vercel; no se puede cambiar desde la app.", 422);
}

// ───────────── Panel, productos, clientes, facturas ─────────────
async function stockBajo(uid: number, lim = 0) {
  const f = await sucFiltro(uid, "sucursal_id");
  return filas(sql`SELECT p.id, p."Nombre_comercial" AS nombre, p."Cant_min_inventario" AS minimo, s.cantidad_disponible AS stock
    FROM productos p JOIN ${stockSub(f)} s ON s.id_producto = p.id
    WHERE p.estado = 'ACTIVO' AND p."Cant_min_inventario" > 0 AND s.cantidad_disponible <= p."Cant_min_inventario" ORDER BY s.cantidad_disponible ${lim ? sql`LIMIT ${lim}` : sql``}`);
}
async function porVencer(uid: number, dias: number, lim = 0) {
  const f = await sucFiltro(uid, "l.sucursal_id");
  return filas(sql`SELECT p.id, p."Nombre_comercial" AS nombre, l.numero_lote AS lote, l.fecha_vencimiento AS vence, l.cantidad_actual AS cantidad
    FROM lotes_medicamentos l JOIN productos p ON p.id = l.id_producto
    WHERE l.cantidad_actual > 0 AND l.fecha_vencimiento BETWEEN (now() AT TIME ZONE 'America/La_Paz')::date AND (now() AT TIME ZONE 'America/La_Paz')::date + ${dias}::int ${f} ORDER BY l.fecha_vencimiento ${lim ? sql`LIMIT ${lim}` : sql``}`);
}
const resumenFactura = (f: Record<string, any>) => ({ id: f.id, numero: f.numero_factura, total: N(f.total), estado: f.estado, fecha: f.fecha ? new Date(f.fecha).toISOString().replace("T", " ").slice(0, 19) : "", cliente: f.cliente ?? "S/N", nit: f.nit ?? null }); // eslint-disable-line @typescript-eslint/no-explicit-any

export async function panel(c: Ctx) {
  const f = await sucFiltro(c.usuario.id, "f.sucursal_id");
  const agg = async (desde: string, hasta: string) => {
    const [r] = await filas(sql`SELECT COUNT(*)::int AS c, COALESCE(SUM(total),0) AS t FROM facturas f WHERE f.estado NOT LIKE 'ANULAD%' ${f}
      AND COALESCE(f.fecha_emision, f.fecha) >= ${desde} AND COALESCE(f.fecha_emision, f.fecha) < ${hasta}`);
    return { cantidad: r.c, total: N(r.t) };
  };
  const d = new Date(), y = d.getFullYear(), m = d.getMonth(), day = d.getDate();
  const iso = (x: Date) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")} 00:00:00`;
  const ultimas = await filas(sql`SELECT f.id, f.numero_factura, f.total, f.estado, COALESCE(f.fecha_emision, f.fecha) AS fecha, c.nombre AS cliente, c.nit_ci AS nit
    FROM facturas f LEFT JOIN clientes c ON c.id = f.id_cliente ORDER BY f.id DESC LIMIT 6`);
  return json({ ok: true, hoy: await agg(iso(new Date(y, m, day)), iso(new Date(y, m, day + 1))), mes: await agg(iso(new Date(y, m, 1)), iso(new Date(y, m + 1, 1))),
    stock_bajo: (await stockBajo(c.usuario.id)).length, por_vencer: (await porVencer(c.usuario.id, 30)).length, ultimas: ultimas.map(resumenFactura) });
}

export async function productos(c: Ctx) {
  const q = (c.url.searchParams.get("q") ?? "").trim(), page = pag(c.url), per = 30;
  const conStock = ["1", "true"].includes(c.url.searchParams.get("solo_con_stock") ?? "");
  const f = await sucFiltro(c.usuario.id, "sucursal_id");
  const where = sql`WHERE true ${q ? sql`AND (p."Nombre_comercial" ILIKE ${like(q)} OR p."Nombre_generico" ILIKE ${like(q)} OR p.codigo ILIKE ${like(q)} OR l.nombre ILIKE ${like(q)} OR m.nombre ILIKE ${like(q)} OR p."Presentacion" ILIKE ${like(q)} OR p."Cod_barrras" = ${q})` : sql``} ${conStock ? sql`AND s.cantidad_disponible > 0` : sql``}`;
  const from = sql`FROM productos p LEFT JOIN ${stockSub(f)} s ON s.id_producto = p.id LEFT JOIN laboratorios l ON l.id = p.id_laboratorio LEFT JOIN marca m ON m.id = p.id_marca ${where}`;
  const [{ n }] = await filas(sql`SELECT COUNT(*)::int AS n ${from}`);
  const data = await filas(sql`SELECT p.id, p.codigo, p."Nombre_comercial", p."Nombre_generico", p."Concentracion", p."Presentacion", p."Precio_venta", p.estado,
    p."Cant_min_inventario", l.nombre AS laboratorio, m.nombre AS marca, COALESCE(s.cantidad_disponible,0) AS stock ${from} ORDER BY p."Nombre_comercial" LIMIT ${per} OFFSET ${(page - 1) * per}`);
  return json({ ok: true, data, pagina: page, ultima: Math.max(1, Math.ceil(n / per)) });
}

async function productoDetalle(c: Ctx, id: number) {
  const [p] = await filas(sql`SELECT p.*, (SELECT nombre FROM laboratorios WHERE id = p.id_laboratorio) AS lab, (SELECT nombre FROM marca WHERE id = p.id_marca) AS mar FROM productos p WHERE p.id = ${id}`);
  if (!p) return msg("Producto no encontrado.", 404);
  const fs = await sucFiltro(c.usuario.id, "sucursal_id"), fl = await sucFiltro(c.usuario.id, "sucursal_id");
  const [st] = await filas(sql`SELECT cantidad_disponible FROM stock WHERE id_producto = ${id} ${fs} LIMIT 1`);
  const lotes = await filas(sql`SELECT numero_lote, fecha_vencimiento, cantidad_actual FROM lotes_medicamentos WHERE id_producto = ${id} AND cantidad_actual > 0 ${fl} ORDER BY fecha_vencimiento`);
  return json({ ok: true, producto: { id: p.id, codigo: p.codigo, barras: p.Cod_barrras, nombre: p.Nombre_comercial, generico: p.Nombre_generico, concentracion: p.Concentracion,
    presentacion: p.Presentacion, laboratorio: p.lab, marca: p.mar, precio: N(p.Precio_venta), estado: p.estado, stock: N(st?.cantidad_disponible), stock_minimo: p.Cant_min_inventario, lotes } });
}
export const producto = (c: Ctx) => productoDetalle(c, Number(c.p[0]));
export async function productoPorCodigo(c: Ctx) {
  const [r] = await filas(sql`SELECT id FROM productos WHERE "Cod_barrras" = ${c.p[0]} OR codigo = ${c.p[0]} LIMIT 1`);
  return r ? productoDetalle(c, r.id) : msg("Producto no encontrado.", 404);
}

export async function clientes(c: Ctx) {
  const q = (c.url.searchParams.get("q") ?? "").trim(), page = pag(c.url), per = 30;
  const w = q ? sql`WHERE nombre ILIKE ${like(q)} OR nit_ci ILIKE ${like(q)}` : sql``;
  const [{ n }] = await filas(sql`SELECT COUNT(*)::int AS n FROM clientes ${w}`);
  const data = await filas(sql`SELECT * FROM clientes ${w} ORDER BY nombre LIMIT ${per} OFFSET ${(page - 1) * per}`);
  return json({ ok: true, data, pagina: page, ultima: Math.max(1, Math.ceil(n / per)) });
}

export async function facturas(c: Ctx) {
  const sp = c.url.searchParams, q = (sp.get("q") ?? "").trim(), page = pag(c.url), per = 25;
  const w = sql`WHERE true ${q ? sql`AND (f.numero_factura ILIKE ${like(q)} OR EXISTS (SELECT 1 FROM clientes c2 WHERE c2.id = f.id_cliente AND (c2.nombre ILIKE ${like(q)} OR c2.nit_ci ILIKE ${like(q)})))` : sql``}
    ${sp.get("desde") ? sql`AND DATE(COALESCE(f.fecha_emision, f.fecha)) >= ${sp.get("desde")}` : sql``} ${sp.get("hasta") ? sql`AND DATE(COALESCE(f.fecha_emision, f.fecha)) <= ${sp.get("hasta")}` : sql``}`;
  const [{ n }] = await filas(sql`SELECT COUNT(*)::int AS n FROM facturas f ${w}`);
  const data = await filas(sql`SELECT f.id, f.numero_factura, f.total, f.estado, COALESCE(f.fecha_emision, f.fecha) AS fecha, c.nombre AS cliente, c.nit_ci AS nit
    FROM facturas f LEFT JOIN clientes c ON c.id = f.id_cliente ${w} ORDER BY f.id DESC LIMIT ${per} OFFSET ${(page - 1) * per}`);
  return json({ ok: true, data: data.map(resumenFactura), pagina: page, ultima: Math.max(1, Math.ceil(n / per)) });
}

export async function factura(c: Ctx) {
  const [f] = await filas(sql`SELECT f.*, c.nombre AS cliente, c.nit_ci AS nit, c.telefono AS cli_tel, u.nombre AS usuario_nombre
    FROM facturas f LEFT JOIN clientes c ON c.id = f.id_cliente LEFT JOIN usuarios u ON u.id = f.id_usuario WHERE f.id = ${Number(c.p[0])}`);
  if (!f) return msg("Factura no encontrada.", 404);
  const det = await filas(sql`SELECT d.cantidad, d.precio_unitario, d.subtotal, p."Nombre_comercial", p."Concentracion" FROM detalle_factura d LEFT JOIN productos p ON p.id = d.id_producto WHERE d.id_factura = ${f.id} ORDER BY d.id`);
  return json({ ok: true, factura: { ...resumenFactura({ ...f, fecha: f.fecha_emision ?? f.fecha }), forma_pago: f.forma_pago, cuf: f.cuf, estado_siat: f.estado_siat, usuario: f.usuario_nombre ?? null,
    cliente_telefono: f.cli_tel ?? null, descuento: f.descuento_valor,
    detalles: det.map((d) => ({ producto: nombreProducto(d.Nombre_comercial ?? "Producto", d.Concentracion), cantidad: N(d.cantidad), precio: N(d.precio_unitario), subtotal: N(d.subtotal) })) } });
}

export async function alertas(c: Ctx) {
  return json({ ok: true, stock_bajo: await stockBajo(c.usuario.id, 100), por_vencer: await porVencer(c.usuario.id, 30, 100) });
}

export async function devolucionDisponible(c: Ctx) {
  const id = Number(c.p[0]);
  const [f] = await filas(sql`SELECT id, estado, numero_factura FROM facturas WHERE id = ${id}`);
  if (!f) return msg("Factura no encontrada.", 404);
  const lineas = await filas(sql`SELECT d.id_producto, p."Nombre_comercial", p."Concentracion", SUM(d.cantidad) AS vendida FROM detalle_factura d JOIN productos p ON p.id = d.id_producto
    WHERE d.id_factura = ${id} GROUP BY d.id_producto, p."Nombre_comercial", p."Concentracion"`);
  const usadas = await filas(sql`SELECT id_producto, SUM(CASE WHEN estado = 'PENDIENTE_AUTORIZACION' THEN cantidad ELSE COALESCE(cantidad_aprobada, cantidad) END)::int AS u
    FROM devoluciones_ventas WHERE id_factura = ${id} AND estado IN ('PENDIENTE_AUTORIZACION','AUTORIZADA','FINALIZADA') GROUP BY id_producto`);
  const notas = await filas(sql`SELECT d.id_producto, SUM(d.cantidad) AS c FROM detalle_notas_credito_debito d JOIN notas_credito_debito n ON n.id = d.id_nota
    WHERE d.seccion = 'DEVOLUCION' AND d.activo AND n.id_factura = ${id} AND (n.estado IS NULL OR n.estado <> 'GENERADA') AND (n.estado_siat IS NULL OR n.estado_siat <> 'ANULADA') GROUP BY d.id_producto`);
  const mu = new Map(usadas.map((x) => [x.id_producto, N(x.u)])), mn = new Map(notas.map((x) => [x.id_producto, N(x.c)]));
  return json({ ok: true, estado: f.estado, numero: f.numero_factura, lineas: lineas.map((l) => ({ id_producto: l.id_producto, nombre: nombreProducto(l.Nombre_comercial, l.Concentracion),
    vendida: Math.trunc(N(l.vendida)), disponible: Math.max(0, Math.trunc(N(l.vendida)) - (mu.get(l.id_producto) ?? 0) - Math.round(mn.get(l.id_producto) ?? 0)) })) });
}

export async function nota(c: Ctx) {
  const [n] = await filas(sql`SELECT * FROM notas_credito_debito WHERE id = ${Number(c.p[0])}`);
  if (!n) return json({ error: "Nota no encontrada" }, 404);
  const det = await filas(sql`SELECT d.seccion, d.cantidad, d.precio_unitario, d.sub_total, p."Nombre_comercial", p."Concentracion" FROM detalle_notas_credito_debito d LEFT JOIN productos p ON p.id = d.id_producto WHERE d.id_nota = ${n.id} AND d.activo ORDER BY d.id`);
  return json({ ...n, detalles: det.map((d) => ({ seccion: d.seccion, nombre_comercial: nombreProducto(d.Nombre_comercial ?? "Producto", d.Concentracion), cantidad: N(d.cantidad), precio_unitario: N(d.precio_unitario), sub_total: N(d.sub_total) })) });
}

export async function catalogos() {
  const act = (t: string) => filas(sql`SELECT id, nombre FROM ${sql.raw(t)} WHERE estado IN ('ACTIVO','1') ORDER BY nombre`);
  return json({ ok: true, marcas: await act("marca"), laboratorios: await act("laboratorios"), formas: await act("forma_farmaceutica"), unidades: await act("unidad_medida"), categorias: await act("categoria"),
    subcategorias: await filas(sql`SELECT s.id, s.nombre, s.id_categoria, c.nombre AS categoria FROM subcategoria s JOIN categoria c ON c.id = s.id_categoria WHERE s.estado = 'ACTIVO' AND c.estado = 'ACTIVO' ORDER BY c.nombre, s.nombre`) });
}

export async function productoEditar(c: Ctx) {
  const [p] = await filas(sql`SELECT * FROM productos WHERE id = ${Number(c.p[0])}`);
  if (!p) return msg("Producto no encontrado.", 404);
  const campos = { codigo: p.codigo, Nombre_comercial: p.Nombre_comercial, Nombre_generico: p.Nombre_generico, Concentracion: p.Concentracion, Presentacion: p.Presentacion,
    Accion_terapeutica: p.Accion_terapeutica, Cod_barrras: p.Cod_barrras, registro_sanitario: p.registro_sanitario, id_marca: p.id_marca, id_laboratorio: p.id_laboratorio,
    id_forma_farmaceutica: p.id_forma_farmaceutica, id_unidad_medida: p.id_unidad_medida, id_subcategoria: p.id_subcategoria, id_categoria: p.id_categoria, Precio_compra: p.Precio_compra, Precio_venta: p.Precio_venta,
    Margen_utilidad: p.Margen_utilidad, cod_impuestos_nacionales: p.cod_impuestos_nacionales, producto_impuestos: p.producto_impuestos, codigo_actividad: p.codigo_actividad,
    codigo_producto_sin: p.codigo_producto_sin, Cod_nandina: p.Cod_nandina, Cantidad_minima_pedido: p.Cant_minima_pedido, Cantidad_maxima_inventario: p.Cant_max_inventario,
    Cantidad_minima_inventario: p.Cant_min_inventario, Tiempo_sin_movimiento: p.Tiempo_sin_movimiento, Alerta_caducidad_dias: p.Alerta_caducidad_dias };
  const b = (v: unknown) => (v ? 1 : 0);
  const flags = { Control_inventario: b(p.Control_inventario), Receta_medica: b(p.receta_medica), Favorito: b(p.favorito), Granel: b(p.Granel), Medicamento_controlado: b(p.Medicamento_controlado), Solo_compra: b(p.Solo_compra), mostrar_en_tienda: b(p.mostrar_en_tienda) };
  return json({ ok: true, id: p.id, estado: p.estado, campos, flags });
}

export async function movimientos(c: Ctx) {
  const sp = c.url.searchParams, q = (sp.get("q") ?? "").trim(), tipo = (sp.get("tipo") ?? "").toUpperCase(), page = pag(c.url), per = 30;
  const f = await sucFiltro(c.usuario.id, "m.sucursal_id");
  const w = sql`WHERE true ${f} ${["INGRESO", "SALIDA"].includes(tipo) ? sql`AND m.tipo = ${tipo}` : sql``} ${q ? sql`AND (p."Nombre_comercial" ILIKE ${like(q)} OR m.documento_referencia ILIKE ${like(q)} OR m.numero_lote ILIKE ${like(q)})` : sql``}`;
  const from = sql`FROM movimientos_inventario m LEFT JOIN productos p ON p.id = m.id_producto LEFT JOIN usuarios u ON u.id = m.id_usuario ${w}`;
  const [{ n }] = await filas(sql`SELECT COUNT(*)::int AS n ${from}`);
  const data = await filas(sql`SELECT m.id, m.tipo, m.subtipo, m.motivo, m.cantidad, m.stock_anterior, m.stock_posterior, m.documento_referencia, m.numero_lote, m.created_at,
    p."Nombre_comercial" AS producto, p."Concentracion", u.nombre AS usuario ${from} ORDER BY m.id DESC LIMIT ${per} OFFSET ${(page - 1) * per}`);
  return json({ ok: true, data, pagina: page, ultima: Math.max(1, Math.ceil(n / per)) });
}

export async function lotesProducto(c: Ctx) {
  const f = await sucFiltro(c.usuario.id, "sucursal_id");
  return json({ ok: true, lotes: await filas(sql`SELECT id, numero_lote, fecha_vencimiento, cantidad_actual, estado FROM lotes_medicamentos WHERE id_producto = ${Number(c.p[0])} AND cantidad_actual > 0 ${f} ORDER BY fecha_vencimiento`) });
}

export async function siatEstado(c: Ctx) {
  const enm = (v?: string | null) => (v ? `${v.slice(0, 4)}…${v.slice(-3)}` : null);
  const ambiente = Number(process.env.SIAT_AMBIENTE ?? process.env.SIN_AMBIENTE ?? 2);
  const [cuis] = await filas(sql`SELECT codigo_cuis, fecha_vigencia, codigo_punto_venta, codigo_sucursal FROM cuis ORDER BY fecha_vigencia DESC NULLS LAST LIMIT 1`);
  const [cufd] = await filas(sql`SELECT cufd, fecha_vigencia FROM cufd ORDER BY fecha_vigencia DESC NULLS LAST LIMIT 1`);
  const [tipoDoc] = await filas(sql`SELECT valor FROM configuraciones WHERE clave = 'factura_tipo_documento'`);
  const vig = (x: unknown) => !!x && new Date(x as string) > new Date();
  const por = async (t: string, col: string) => Object.fromEntries((await filas(sql`SELECT ${sql.raw(col)} AS k, COUNT(*)::int AS n FROM ${sql.raw(t)} WHERE ${sql.raw(col)} IS NOT NULL GROUP BY ${sql.raw(col)}`)).map((r) => [r.k, r.n]));
  const f = await sucFiltro(c.usuario.id, "sucursal_id");
  const [pend] = await filas(sql`SELECT COUNT(*)::int AS n FROM facturas WHERE estado = 'PENDIENTE_SIAT' ${f}`);
  return json({ ok: true, ambiente, ambiente_texto: ambiente === 1 ? "Producción" : "Pruebas / piloto",
    tipo_documento: tipoDoc?.valor === "factura" ? "Factura electrónica (SIAT)" : "Nota de venta (sin SIAT)",
    credenciales_cargadas: !!(process.env.SIAT_API_KEY ?? process.env.SIN_API_KEY ?? "").trim(),
    cuis: cuis ? { codigo: enm(cuis.codigo_cuis), vence: cuis.fecha_vigencia, vigente: vig(cuis.fecha_vigencia), punto_venta: cuis.codigo_punto_venta, sucursal: cuis.codigo_sucursal } : null,
    cufd: cufd ? { codigo: enm(cufd.cufd), vence: cufd.fecha_vigencia, vigente: vig(cufd.fecha_vigencia) } : null,
    facturas_por_estado_siat: await por("facturas", "estado_siat"), facturas_pendientes: pend.n, paquetes_por_estado: await por("siat_paquetes", "estado_paquete"),
    eventos_recientes: await filas(sql`SELECT id, descripcion, fecha_inicio_evento, fecha_fin_evento, estado_evento FROM siat_eventos ORDER BY id DESC LIMIT 5`) });
}

// ───────────── MovilSiatController: acciones de contingencia (admin + código) ─────────────
const kSiat = (c: Ctx) => `movil:siat-desbloqueado:${c.usuario.id}`;
export async function siatAcciones(c: Ctx) { const no = soloAdmin(c); if (no) return no; return json({ ok: true, desbloqueado: await banderaSegundos(kSiat(c)), destino_codigo: destinoEnmascarado() }); }
export async function siatCodigo(c: Ctx) {
  const no = soloAdmin(c); if (no) return no;
  const k = `movil-siat-codigo:${c.usuario.id}`;
  if (await limiteExcedido(k, 6)) return msg("Demasiadas solicitudes. Espere unos minutos.", 429);
  await limiteGolpe(k, 900);
  const r = await enviarCodigo("siat", String(c.usuario.id), "Código para acciones de contingencia SIAT", `<p>Habilita por 10 minutos las <b>acciones de contingencia de SIAT</b> (registrar eventos, generar, enviar e inactivar paquetes) desde la app móvil.</p><p>Usuario: <b>${c.usuario.nombre}</b></p>`, ipDe(c.req));
  return json({ ok: r.ok, message: r.mensaje, ...(r.espera ? { espera: r.espera } : {}) }, r.ok ? 200 : 422);
}
export async function siatVerificar(c: Ctx) {
  const no = soloAdmin(c); if (no) return no;
  const codigo = String((await body(c.req)).codigo ?? "");
  if (!codigo) return json({ message: "The codigo field is required.", errors: { codigo: ["The codigo field is required."] } }, 422);
  const k = `movil-siat-verif:${c.usuario.id}`;
  if (await limiteExcedido(k, 15)) return msg("Demasiados intentos. Espere unos minutos.", 429);
  const r = await verificarCodigo("siat", String(c.usuario.id), codigo);
  if (!r.ok) { await limiteGolpe(k, 900); return msg(r.mensaje, 422); }
  await banderaSet(kSiat(c), 600);
  await registrarAuditoria({ idUsuario: c.usuario.id, modulo: "movil", tabla: "siat", accion: "SIAT_DESBLOQUEO", req: c.req });
  return json({ ok: true, message: "Acciones habilitadas por 10 minutos.", segundos: 600 });
}
export async function siatBloquear(c: Ctx) { await banderaSet(kSiat(c), 0); return json({ ok: true, message: "Acciones bloqueadas de nuevo." }); }
/** Guardia de las acciones de contingencia: admin + desbloqueo vigente. Devuelve respuesta de error o null. */
export async function guardiaSiat(c: Ctx, accion: string) {
  const no = soloAdmin(c); if (no) return no;
  if ((await banderaSegundos(kSiat(c))) <= 0) return json({ ok: false, success: false, code: "SIAT_BLOQUEADO", message: "Primero habilite las acciones con el código de 6 dígitos que llega al correo." }, 403);
  await registrarAuditoria({ idUsuario: c.usuario.id, modulo: "movil", tabla: "siat", accion: `SIAT_MOVIL_${accion}`, req: c.req });
  return null;
}

/** POST /facturas/{id}/enviar-correo: reenvía el documento por correo (misma lógica del módulo SIAT). */
export async function enviarCorreoFactura(c: Ctx) {
  const { enviarCorreoDocumento } = await import("@/lib/siat/correo-documento");
  const r = await enviarCorreoDocumento(Number(c.p[0]), "emision", { idUsuario: c.usuario.id, req: c.req });
  const ok = r.ok || !!r.omitido;
  return json({ ok, success: ok, message: r.ok ? "Correo enviado." : r.omitido ?? r.error ?? "No se pudo enviar el correo." }, ok ? 200 : 422);
}

/** Ticket en HTML (mismo diseño que la web) para imprimirlo desde el teléfono. */
export async function ticketFactura(c: Ctx) {
  const { cargarDocumento, htmlTicket } = await import("@/lib/siat/impresion");
  const { datosEmpresaImpresion } = await import("@/lib/siat/empresa-impresion");
  const doc = await cargarDocumento(Number(c.p[0]));
  if (!doc) return msg("Factura no encontrada.", 404);
  const html = await htmlTicket(doc, { paraPdf: true, anchoMm: (await datosEmpresaImpresion()).anchoMm });
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8" } });
}
