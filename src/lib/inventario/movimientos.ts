import { sql } from "drizzle-orm";
import { db } from "@/db";
import { registrarAuditoria } from "@/lib/audit";
import { HttpError, requerir, type UsuarioSesion } from "./acceso";
import { cantidadDisponibleDevolver } from "@/lib/ventas/devoluciones";
import { lotesParaDevolver } from "@/lib/ventas/lotes-devolucion";
import { descarteTx, devolucionTx, enTransaccion, ingresoTx, resumenStock, salidaTx, StockException, type ResultadoMov } from "./stock";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;
const rows = (r: unknown): Row[] => (r as { rows: Row[] }).rows ?? (r as Row[]);
const PERMISO_LISTA = "inventario_movimientos|inventario_ingresos|inventario_salidas";
const MOTIVOS_INGRESO = ["ajuste", "devolucion_proveedor", "donacion", "merma"];
const MOTIVOS_SALIDA = ["venta", "descarte", "donacion", "ajuste", "merma"];
const esFecha = (v: unknown) => typeof v === "string" && !isNaN(Date.parse(v));
const fechaDoc = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && esFecha(v) ? v : null);
const s = (v: unknown, max: number) => (v === undefined || v === null || v === "" ? null : String(v).slice(0, max));

// ── Ingresos ─────────────────────────────────────────────────────────────────
export async function registrarIngreso(u: UsuarioSesion, body: Record<string, unknown> | Record<string, unknown>[], req: Request) {
  let data = Array.isArray(body) ? body : body.id_producto !== undefined ? [body] : [];
  if (!data.length) throw new HttpError(400, "Debe enviar un producto o un array de productos");
  if (data.some((p) => p && p.id_movimiento)) throw new HttpError(422, "La edición de ingresos está temporalmente deshabilitada; registre un ajuste.");

  data.forEach((p, i) => {
    const pre = `Error en producto ${i + 1}: `;
    if (!p || typeof p !== "object") throw new HttpError(422, `${pre}formato inválido`);
    if (!Number.isInteger(Number(p.id_producto)) || Number(p.id_producto) < 1) throw new HttpError(422, `${pre}El campo id producto es obligatorio.`);
    if (!/^\d+$/.test(String(p.cantidad ?? "")) || Number(p.cantidad) < 1) throw new HttpError(422, `${pre}La cantidad debe ser un entero mayor o igual a 1.`);
    if (!MOTIVOS_INGRESO.includes(String(p.motivo))) throw new HttpError(422, `${pre}El motivo seleccionado no es válido.`);
    if (!p.numero_lote && !p.fecha_vencimiento) throw new HttpError(422, `${pre}Todo ingreso requiere lote: indique número de lote (Nro. Documento) y fecha de vencimiento.`);
    if (p.numero_lote && !p.fecha_vencimiento) throw new HttpError(422, `${pre}Para registrar un lote indique la fecha de vencimiento.`);
    if (p.fecha_vencimiento && !p.numero_lote) throw new HttpError(422, `${pre}Para registrar un lote indique el número de lote (Nro. Documento).`);
    if (p.fecha_vencimiento && !esFecha(p.fecha_vencimiento)) throw new HttpError(422, `${pre}La fecha de vencimiento no es válida.`);
    if (p.costo_unitario !== undefined && p.costo_unitario !== null && p.costo_unitario !== "" && (isNaN(Number(p.costo_unitario)) || Number(p.costo_unitario) < 0)) throw new HttpError(422, `${pre}El costo unitario no es válido.`);
  });

  // Atómico: una transacción para todas las líneas, orden por id_producto (mismo orden de bloqueo).
  const orden = data.map((_, i) => i).sort((a, b) => Number(data[a].id_producto) - Number(data[b].id_producto) || a - b);
  let resultados: Record<number, ResultadoMov>;
  try {
    resultados = await enTransaccion(async (tx) => {
      const res: Record<number, ResultadoMov> = {};
      for (const i of orden) {
        const p = data[i];
        try {
          res[i] = await ingresoTx(tx, Number(p.id_producto), String(p.cantidad), {
            idUsuario: u.id, sucursalId: u.sucursalId, motivo: String(p.motivo), documentoReferencia: s(p.documento_referencia, 100), observacion: s(p.observacion, 500), fechaDocumento: fechaDoc(p.fecha),
            costoUnitario: p.costo_unitario as number | null ?? null,
            lote: p.numero_lote ? { numero_lote: String(p.numero_lote), fecha_vencimiento: String(p.fecha_vencimiento), fecha_fabricacion: (p.fecha_fabricacion as string) ?? null, costo_unitario: (p.costo_unitario as number) ?? null } : undefined,
          });
        } catch (e) {
          if (e instanceof StockException) throw new StockException(`Error en producto ${i + 1}: ${e.message}`, e.status, e.contexto);
          throw e;
        }
      }
      return res;
    });
  } catch (e) { if (e instanceof StockException) throw e; throw e; }

  data = data.slice();
  const lista = Object.keys(resultados).map(Number).sort((a, b) => a - b).map((i) => resultados[i]);
  const detalles = lista.map((r) => ({
    id_movimiento: r.id_movimiento, producto_id: r.id_producto, cantidad: r.cantidad, lote_id: r.porciones[0]?.id_lote ?? null,
    numero_lote: r.porciones[0]?.numero_lote ?? "SIN LOTE", stock_anterior: r.stock_anterior, stock_posterior: r.stock_posterior,
  }));
  for (const r of lista) {
    await registrarAuditoria({ idUsuario: u.id, modulo: "inventario_ingresos", tabla: "movimientos_inventario", registroId: r.id_movimiento, accion: "INGRESO", despues: r, req });
  }
  return {
    movimiento_id: lista[0].id_movimiento, movimientos: detalles.map((d) => d.id_movimiento), cantidad_detalles: detalles.length,
    cantidad_total: detalles.reduce((a, d) => a + d.cantidad, 0), detalles, es_edicion: false,
    mensaje: `Ingreso registrado correctamente con ${detalles.length} productos`,
  };
}

// ── Salidas ──────────────────────────────────────────────────────────────────
async function prepararSalida(u: UsuarioSesion, b: Record<string, unknown>) {
  const pid = Number(b.id_producto);
  if (!pid) throw new HttpError(422, "El campo id producto es obligatorio.");
  if (!/^\d+$/.test(String(b.cantidad ?? "")) || Number(b.cantidad) < 1) throw new HttpError(422, "La cantidad debe ser un entero mayor o igual a 1.");
  const motivo = String(b.motivo);
  if (!MOTIVOS_SALIDA.includes(motivo)) throw new HttpError(422, "El motivo seleccionado no es válido.");
  if (b.id_movimiento) throw new HttpError(422, "La edición de salidas no está disponible; registre un ajuste o una devolución.");
  const cantidad = Number(b.cantidad);
  const idLote = b.id_lote ? Number(b.id_lote) : null;

  const [prod] = rows(await db.execute(sql`SELECT id, "Medicamento_controlado" AS ctrl FROM productos WHERE id = ${pid}`));
  if (!prod) throw new HttpError(422, "El producto seleccionado no existe.");
  if (prod.ctrl && !b.documento_autorizacion) throw new HttpError(422, "⚠️ Medicamento CONTROLADO: Se requiere documento de autorización (receta médica)");
  const soloSinLote = !idLote && !!b.sin_lote;
  if (soloSinLote) {
    const sl = (await resumenStock(pid, u.sucursalId)).sin_lote;
    if (sl < cantidad) throw new HttpError(422, `❌ Stock SIN LOTE insuficiente. Disponible: ${sl}, solicitado: ${cantidad}`);
  }

  const op = { idUsuario: u.id, sucursalId: u.sucursalId, idLote, motivo, subtipo: "SALIDA_MANUAL", documentoReferencia: s(b.documento_referencia, 255), observacion: s(b.observacion, 500), tipoDocumento: s(b.tipo_documento, 255), fechaDocumento: fechaDoc(b.fecha) };
  return { pid, cantidad, motivo, soloSinLote, tipoDoc: String(b.tipo_documento ?? ""), op };
}

async function aplicarSalida(tx: Parameters<Parameters<typeof enTransaccion>[0]>[0], l: Awaited<ReturnType<typeof prepararSalida>>) {
  const r = await (["descarte", "merma"].includes(l.motivo)
    ? descarteTx(tx, l.pid, l.cantidad, l.motivo === "merma" ? "merma" : /venc/i.test(l.tipoDoc) ? "vencimiento" : "otro", l.op)
    : salidaTx(tx, l.pid, l.cantidad, l.op));
  // La consulta previa es sin bloqueo: si otro se llevó el SIN LOTE entretanto, no se toma de un lote.
  if (l.soloSinLote && r.porciones.some((p) => p.id_lote !== null)) throw new StockException("Stock SIN LOTE insuficiente.");
  return r;
}

const respuestaSalida = (r: ResultadoMov) => {
  const unLote = r.porciones.length === 1 && r.porciones[0].id_lote ? r.porciones[0] : null;
  return { success: true, movimiento_id: r.id_movimiento, lote_usado: unLote ? { id_lote: unLote.id_lote, numero_lote: unLote.numero_lote } : null, porciones: r.porciones, stock_nuevo: r.stock_posterior, es_edicion: false, mensaje: "Salida registrada correctamente" };
};

/** Un producto, o un documento completo (array): se registran todas las líneas o ninguna. */
export async function registrarSalida(u: UsuarioSesion, body: Record<string, unknown> | Record<string, unknown>[], req: Request) {
  const data = Array.isArray(body) ? body : [body];
  if (!data.length || data.length > 200) throw new HttpError(422, "Debe enviar entre 1 y 200 productos.");
  const prefijo = (i: number) => (Array.isArray(body) ? `Error en producto ${i + 1}: ` : "");

  const lineas: Awaited<ReturnType<typeof prepararSalida>>[] = [];
  for (const [i, p] of data.entries()) {
    try { lineas.push(await prepararSalida(u, p ?? {})); }
    catch (e) { if (e instanceof HttpError && e.status === 422) throw new HttpError(422, prefijo(i) + e.message); throw e; }
  }

  // Orden por producto: mismo orden de bloqueo que ventas e ingresos.
  const orden = lineas.map((_, i) => i).sort((a, b) => lineas[a].pid - lineas[b].pid || a - b);
  let documento: string | null = null;
  let lista: ResultadoMov[];
  try {
    lista = await enTransaccion(async (tx) => {
      const res: ResultadoMov[] = [];
      for (const i of orden) {
        try { res[i] = await aplicarSalida(tx, lineas[i]); }
        catch (e) {
          if (e instanceof StockException) throw new StockException(prefijo(i) + e.message, e.status, e.contexto);
          throw e;
        }
      }
      // Sin número escrito, el documento toma el de su primer movimiento: no puede repetirse.
      if (Array.isArray(body)) {
        documento = lineas[0].op.documentoReferencia ?? `SA-${new Date(Date.now() - 4 * 3600_000).toISOString().slice(0, 10).replace(/-/g, "")}-${res[0].id_movimiento}`;
        await tx.execute(sql`UPDATE movimientos_inventario SET documento_referencia = ${documento} WHERE id IN (${sql.join(res.map((r) => sql`${r.id_movimiento}`), sql`, `)})`);
      }
      return res;
    });
  } catch (e) { if (e instanceof StockException) throw new HttpError(422, "❌ " + e.message); throw e; }

  for (const r of lista) {
    await registrarAuditoria({ idUsuario: u.id, modulo: "inventario_salidas", tabla: "movimientos_inventario", registroId: r.id_movimiento, accion: "SALIDA", despues: r, req });
  }
  return {
    data: Array.isArray(body) ? { success: true, documento: documento!, movimientos: lista.map((r) => r.id_movimiento), detalles: lista.map(respuestaSalida) } : respuestaSalida(lista[0]),
    message: "Salida registrada correctamente",
  };
}

export async function registrarDevolucionCliente(u: UsuarioSesion, b: Record<string, unknown>, req: Request) {
  const pid = Number(b.id_producto);
  if (!pid || !/^\d+$/.test(String(b.cantidad ?? "")) || Number(b.cantidad) < 1) throw new HttpError(422, "Datos inválidos: producto y cantidad (≥1) son obligatorios.");
  const cantidad = Number(b.cantidad);
  const idFactura = Number(b.id_factura) || null;
  const numero = s(b.numero_factura, 255);
  if (!idFactura && !numero) throw new HttpError(422, "Indique la factura de la venta que se devuelve.");
  const motivo = s(b.motivo_devolucion, 255) ?? "devolución cliente";

  // El original restaba stock aquí (bug). Una devolución de cliente REPONE stock, y solo lo que salió en esa venta.
  const r = await enTransaccion(async (tx) => {
    // La factura queda bloqueada: dos devoluciones simultáneas no consumen el mismo saldo.
    const facturas = rows(await tx.execute(sql`SELECT id, numero_factura, estado, sucursal_id FROM facturas
      WHERE ${idFactura ? sql`id = ${idFactura}` : sql`numero_factura = ${numero}`} ORDER BY id FOR UPDATE`));
    if (!facturas.length) throw new HttpError(422, "La factura indicada no existe.");
    if (facturas.length > 1) throw new HttpError(422, "Hay más de una factura con ese número; indique id_factura.");
    const f = facturas[0];
    if (String(f.estado ?? "").toUpperCase() === "ANULADA") throw new HttpError(422, "La factura de origen está anulada.");
    const max = await cantidadDisponibleDevolver(tx, f.id, pid);
    if (cantidad > max) throw new HttpError(422, `La cantidad a devolver (${cantidad}) supera lo que queda por devolver de esa factura (${max}).`);
    const [det] = rows(await tx.execute(sql`SELECT id_lote FROM detalle_factura WHERE id_factura = ${f.id} AND id_producto = ${pid} ORDER BY id LIMIT 1`));
    const sucursalId = f.sucursal_id ?? u.sucursalId;
    // Queda registrada como devolución finalizada para que no pueda devolverse otra vez (ni por nota de crédito).
    await tx.execute(sql`INSERT INTO devoluciones_ventas (id_factura, id_producto, cantidad, cantidad_aprobada, motivo, observacion, estado,
        id_usuario_registra, id_usuario_autoriza, sucursal_id, fecha_autorizacion, fecha_completacion)
      VALUES (${f.id}, ${pid}, ${cantidad}, ${cantidad}, ${motivo}, ${s(b.observacion, 500)}, 'FINALIZADA', ${u.id}, ${u.id}, ${sucursalId}, now(), now())`);
    // Cada lote recupera lo que salió de él; el primer movimiento es el que se informa.
    let primero: ResultadoMov | undefined;
    for (const p of await lotesParaDevolver(tx, f.id, pid, cantidad, det?.id_lote ?? null)) {
      const mov = await devolucionTx(tx, pid, p.cantidad, {
        idUsuario: u.id, sucursalId, idLote: p.idLote, subtipo: "DEVOLUCION_CLIENTE", motivo: "devolucion cliente", permitirInactivo: true,
        documentoReferencia: f.numero_factura ?? `VENTA-${f.id}`, observacion: [b.motivo_devolucion, b.observacion].filter(Boolean).join(" | ") || null,
      });
      primero ??= mov;
    }
    return primero!;
  });
  await registrarAuditoria({ idUsuario: u.id, modulo: "inventario_movimientos", tabla: "movimientos_inventario", registroId: r.id_movimiento, accion: "DEVOLUCION_CLIENTE", despues: r, req });
  return { movimiento_id: r.id_movimiento, mensaje: `Devolución registrada: ${cantidad} unidades` };
}

export async function registrarDescarte(u: UsuarioSesion, b: Record<string, unknown>, req: Request) {
  const razones = ["vencimiento", "dano", "merma", "robo", "obsoleto", "otro"];
  if (!b.id_lote) throw new HttpError(422, "El campo lote es obligatorio.");
  if (!/^\d+$/.test(String(b.cantidad ?? "")) || Number(b.cantidad) < 1) throw new HttpError(422, "La cantidad debe ser un entero mayor o igual a 1.");
  if (!razones.includes(String(b.razon))) throw new HttpError(422, "La razón seleccionada no es válida.");
  if (!b.documento_autorizacion) throw new HttpError(422, "El campo documento autorizacion es obligatorio.");
  const [lote] = rows(await db.execute(sql`SELECT id, id_producto FROM lotes_medicamentos WHERE id = ${Number(b.id_lote)}`));
  if (!lote) throw new HttpError(422, "El lote seleccionado no existe.");
  const r = await enTransaccion((tx) => descarteTx(tx, lote.id_producto, Number(b.cantidad), String(b.razon), {
    idUsuario: u.id, sucursalId: u.sucursalId, idLote: lote.id, documentoReferencia: String(b.documento_autorizacion), tipoDocumento: "DESCARTE",
    observacion: `Descarte — motivo: ${b.razon}` + (b.observacion ? ` | ${b.observacion}` : ""), permitirInactivo: true,
  }));
  await registrarAuditoria({ idUsuario: u.id, modulo: "inventario_movimientos", tabla: "movimientos_inventario", registroId: r.id_movimiento, accion: "DESCARTE", despues: r, req });
  return { movimiento_id: r.id_movimiento, mensaje: `Descarte registrado: ${b.cantidad} unidades | Motivo: ${b.razon}` };
}

// ── Listados ─────────────────────────────────────────────────────────────────
type F = { tipo?: string; fecha_inicio?: string; fecha_fin?: string; motivo?: string; documento?: string; id_producto?: string; id_usuario?: string; numero_lote?: string; busqueda?: string; page?: number; agrupar?: boolean };
// El tipo que ve el usuario es COALESCE(subtipo, tipo) (FACTURA, COMPRA, SALIDA_MANUAL…): su filtro compara con ambos (VENTA = FACTURA).
const tipoUsuario = (f: F, tipoFijo?: string) => (tipoFijo || !f.tipo ? null : f.tipo === "VENTA" ? "FACTURA" : f.tipo);
const cond = (f: F, tipoFijo?: string) => sql`
  (${tipoFijo || null}::text IS NULL OR m.tipo = ${tipoFijo || null})
  AND (${tipoUsuario(f, tipoFijo)}::text IS NULL OR upper(m.subtipo) = upper(${tipoUsuario(f, tipoFijo)}) OR (m.subtipo IS NULL AND upper(m.tipo) = upper(${tipoUsuario(f, tipoFijo)})))
  AND (${f.fecha_inicio || null}::date IS NULL OR COALESCE(m.fecha_documento, (m.created_at - interval '4 hours')::date) >= ${f.fecha_inicio || null}::date)
  AND (${f.fecha_fin || null}::date IS NULL OR COALESCE(m.fecha_documento, (m.created_at - interval '4 hours')::date) <= ${f.fecha_fin || null}::date)
  AND (${f.motivo || null}::text IS NULL OR m.motivo = ${f.motivo || null})
  AND (${f.documento || null}::text IS NULL OR m.documento_referencia = ${f.documento || null})
  AND (${f.id_producto || null}::int IS NULL OR m.id_producto = ${f.id_producto || null}::int)
  AND (${f.id_usuario || null}::int IS NULL OR m.id_usuario = ${f.id_usuario || null}::int)
  AND (${f.numero_lote ? "%" + f.numero_lote + "%" : null}::text IS NULL OR m.numero_lote ILIKE ${f.numero_lote ? "%" + f.numero_lote + "%" : null})
  AND (${f.busqueda ? "%" + f.busqueda + "%" : null}::text IS NULL OR p."Nombre_comercial" ILIKE ${f.busqueda ? "%" + f.busqueda + "%" : null}
       OR p.codigo ILIKE ${f.busqueda ? "%" + f.busqueda + "%" : null} OR p."Cod_barrras" ILIKE ${f.busqueda ? "%" + f.busqueda + "%" : null})`;

const SEL = sql`m.*, m.created_at::text AS created_at, m.fecha_vencimiento_lote::text AS fecha_vencimiento_lote, m.fecha_documento::text AS fecha_documento,
  (SELECT string_agg(COALESCE(d.numero_lote, 'SIN LOTE'), ', ' ORDER BY d.id) FROM detalle_movimiento d WHERE d.id_movimiento = m.id) AS lotes_usados,
  json_build_object('id', p.id, 'codigo', p.codigo, 'Nombre_comercial', p."Nombre_comercial", 'Nombre_generico', p."Nombre_generico", 'nombre_comercial', p."Nombre_comercial") AS producto,
  json_build_object('id', us.id, 'nombre', us.nombre, 'apellidos', us.apellidos) AS usuario,
  CASE WHEN l.id IS NULL THEN NULL ELSE json_build_object('id', l.id, 'numero_lote', l.numero_lote, 'fecha_vencimiento', l.fecha_vencimiento::text) END AS lote`;
const FROM = sql`FROM movimientos_inventario m LEFT JOIN productos p ON p.id = m.id_producto LEFT JOIN usuarios us ON us.id = m.id_usuario LEFT JOIN lotes_medicamentos l ON l.id = m.id_lote`;

async function pagina(f: F, tipoFijo: string | undefined, sucursalId: number, porPagina = 50) {
  const page = Math.max(1, f.page ?? 1); const off = (page - 1) * porPagina;
  const where = sql`${cond(f, tipoFijo)} AND m.sucursal_id = ${sucursalId}`;
  const total = Number(rows(await db.execute(sql`SELECT count(*)::int AS n ${FROM} WHERE ${where}`))[0].n);
  const data = rows(await db.execute(sql`SELECT ${SEL} ${FROM} WHERE ${where} ORDER BY m.created_at DESC, m.id DESC LIMIT ${porPagina} OFFSET ${off}`));
  return { data, total, per_page: porPagina, current_page: page, last_page: Math.max(1, Math.ceil(total / porPagina)) };
}

export async function listarMovimientos(f: F, sucursalId = 1) { await requerir(PERMISO_LISTA, "ver"); return pagina(f, undefined, sucursalId); }

/** Todo lo filtrado, sin paginar (exportación). */
export async function exportarMovimientos(f: F, sucursalId = 1) { await requerir(PERMISO_LISTA, "ver"); return pagina({ ...f, page: 1 }, undefined, sucursalId, 100000); }

export async function listarIngresos(f: F, sucursalId = 1) {
  await requerir(PERMISO_LISTA, "ver");
  const r = await pagina(f, "INGRESO", sucursalId);
  const ids = r.data.map((m) => m.id);
  const det = ids.length ? rows(await db.execute(sql`SELECT d.id_movimiento, d.id_producto, d.cantidad, d.numero_lote, COALESCE(d.fecha_vencimiento, l.fecha_vencimiento)::text AS fecha_vencimiento,
      p."Nombre_comercial", p."Nombre_generico" FROM detalle_movimiento d LEFT JOIN productos p ON p.id = d.id_producto LEFT JOIN lotes_medicamentos l ON l.id = d.id_lote
      WHERE d.id_movimiento IN (${sql.join(ids.map((i) => sql`${i}`), sql`, `)})`)) : [];
  for (const m of r.data) {
    const ds = det.filter((d) => d.id_movimiento === m.id);
    m.producto_nombre = m.producto?.Nombre_comercial ?? "N/A";
    m.productos_info = ds.length
      ? ds.map((d) => ({ id_producto: d.id_producto, nombre_comercial: d.Nombre_comercial ?? "N/A", nombre_generico: d.Nombre_generico ?? "N/A", cantidad: d.cantidad, numero_lote: d.numero_lote, fecha_vencimiento: d.fecha_vencimiento }))
      : [{ id_producto: m.id_producto, nombre_comercial: m.producto?.Nombre_comercial ?? "N/A", nombre_generico: m.producto?.Nombre_generico ?? "N/A", cantidad: m.cantidad, numero_lote: m.numero_lote ?? m.lote?.numero_lote, fecha_vencimiento: m.lote?.fecha_vencimiento ?? m.fecha_vencimiento_lote }];
  }
  return r;
}

export async function listarSalidas(f: F, sucursalId = 1) {
  await requerir(PERMISO_LISTA, "ver");
  if (!f.agrupar) return pagina(f, "SALIDA", sucursalId, f.documento ? 1000 : 50);
  const page = Math.max(1, f.page ?? 1); const off = (page - 1) * 50;
  const where = sql`${cond(f, "SALIDA")} AND m.sucursal_id = ${sucursalId}`;
  const doc = sql`CASE WHEN m.documento_referencia IS NULL OR m.documento_referencia = '' THEN m.id::text ELSE m.documento_referencia END`;
  const total = Number(rows(await db.execute(sql`SELECT count(*)::int AS n FROM (SELECT 1 ${FROM} WHERE ${where} GROUP BY ${doc}, (m.created_at - interval '4 hours')::date, m.motivo) x`))[0].n);
  const data = rows(await db.execute(sql`SELECT min(m.id) AS id, m.motivo, max(m.observacion) AS observacion, max(m.documento_referencia) AS documento_referencia, max(m.created_at)::text AS created_at,
      (m.created_at - interval '4 hours')::date::text AS dia, max(m.fecha_documento)::text AS fecha_documento, max(m.tipo_documento) AS tipo_documento, count(*)::int AS items ${FROM} WHERE ${where} GROUP BY ${doc}, (m.created_at - interval '4 hours')::date, m.motivo ORDER BY max(m.created_at) DESC, min(m.id) DESC LIMIT 50 OFFSET ${off}`));
  return { data, total, per_page: 50, current_page: page, last_page: Math.max(1, Math.ceil(total / 50)) };
}

export async function movimientoPorId(id: number) {
  await requerir(PERMISO_LISTA, "ver");
  const [m] = rows(await db.execute(sql`SELECT ${SEL} ${FROM} WHERE m.id = ${id}`));
  if (!m) throw new HttpError(404, "Movimiento no encontrado");
  return m;
}

export async function ingresoCompleto(id: number, sucursalId = 1) {
  await requerir(PERMISO_LISTA, "ver");
  const [m] = rows(await db.execute(sql`SELECT m.*, m.fecha_documento::text AS fd, us.nombre AS usuario_nombre FROM movimientos_inventario m LEFT JOIN usuarios us ON us.id = m.id_usuario WHERE m.id = ${id}`));
  if (!m) throw new HttpError(404, "Movimiento no encontrado");
  let det = rows(await db.execute(sql`SELECT d.id, d.id_producto, p."Nombre_generico", p."Nombre_comercial", p."Precio_venta" AS precio_venta, d.cantidad, d.numero_lote, d.fecha_vencimiento::text AS fecha_vencimiento,
      l.fecha_vencimiento::text AS lote_fecha_vencimiento, d.costo_unitario, l.numero_lote AS lote_numero
    FROM detalle_movimiento d JOIN productos p ON p.id = d.id_producto LEFT JOIN lotes_medicamentos l ON l.id = d.id_lote
    WHERE d.id_movimiento IN (SELECT o.id FROM movimientos_inventario o JOIN movimientos_inventario b ON b.id = ${id} AND o.created_at = b.created_at AND o.id_usuario = b.id_usuario AND o.tipo = b.tipo AND o.sucursal_id = b.sucursal_id) ORDER BY d.id_movimiento, d.id`));
  if (!det.length && m.id_producto && m.cantidad) {
    const [p] = rows(await db.execute(sql`SELECT "Nombre_generico", "Nombre_comercial", "Precio_venta" AS precio_venta FROM productos WHERE id = ${m.id_producto}`));
    det = [{ id: null, id_producto: m.id_producto, Nombre_generico: p?.Nombre_generico, Nombre_comercial: p?.Nombre_comercial, precio_venta: p?.precio_venta, cantidad: m.cantidad, numero_lote: m.numero_lote, fecha_vencimiento: m.fecha_vencimiento_lote, lote_fecha_vencimiento: m.fecha_vencimiento_lote, costo_unitario: m.costo_unitario ?? 0, lote_numero: m.numero_lote }];
  }
  const detalles = [];
  for (const d of det) {
    const [st] = rows(await db.execute(sql`SELECT cantidad_disponible, stock_total FROM stock WHERE id_producto = ${d.id_producto} AND sucursal_id = ${sucursalId} LIMIT 1`));
    detalles.push({ id: d.id, id_producto: d.id_producto, nombre_generico: d.Nombre_generico, nombre_comercial: d.Nombre_comercial, cantidad: d.cantidad, precio_unitario: d.costo_unitario, precio_venta: d.precio_venta,
      numero_lote: d.numero_lote ?? d.lote_numero, fecha_vencimiento: d.fecha_vencimiento ?? d.lote_fecha_vencimiento ?? m.fecha_vencimiento_lote, existencia: st ? (st.cantidad_disponible ?? st.stock_total ?? 0) : 0 });
  }
  return { id: m.id, tipo: m.tipo, motivo: m.motivo, id_producto: m.id_producto, cantidad: m.cantidad, id_lote: m.id_lote, usuario: m.usuario_nombre ?? null, created_at: m.created_at, fecha_documento: m.fd, documento_referencia: m.documento_referencia, observacion: m.observacion, detalles };
}

export async function estadisticasMovimientos(sucursalId = 1) {
  await requerir(PERMISO_LISTA, "ver");
  const [r] = rows(await db.execute(sql`SELECT
    (SELECT count(*)::int FROM movimientos_inventario WHERE tipo='SALIDA' AND (created_at - interval '4 hours')::date = (now() AT TIME ZONE 'America/La_Paz')::date AND sucursal_id=${sucursalId}) AS salidas_hoy,
    (SELECT COALESCE(sum(cantidad),0)::int FROM movimientos_inventario WHERE tipo='SALIDA' AND sucursal_id=${sucursalId}) AS total_extraido,
    (SELECT COALESCE(sum(cantidad_actual),0)::int FROM lotes_medicamentos WHERE estado='VENCIDO' AND sucursal_id=${sucursalId}) AS medicamentos_vencidos,
    (SELECT COALESCE(sum(cantidad_actual),0)::int FROM lotes_medicamentos WHERE estado='ACTIVO' AND fecha_vencimiento <= (now() AT TIME ZONE 'America/La_Paz')::date + 30 AND fecha_vencimiento > (now() AT TIME ZONE 'America/La_Paz')::date AND sucursal_id=${sucursalId}) AS proximos_vencer`));
  return r;
}

export async function lotesParaDescarte(sucursalId = 1) {
  await requerir(PERMISO_LISTA, "ver");
  return rows(await db.execute(sql`SELECT l.*, l.fecha_vencimiento::text AS fecha_vencimiento, json_build_object('id', p.id, 'Nombre_comercial', p."Nombre_comercial", 'codigo', p.codigo) AS producto
    FROM lotes_medicamentos l LEFT JOIN productos p ON p.id = l.id_producto
    WHERE l.estado <> 'DESCARTADO' AND l.cantidad_actual > 0 AND l.sucursal_id = ${sucursalId} AND (l.estado = 'VENCIDO' OR l.fecha_vencimiento <= (now() AT TIME ZONE 'America/La_Paz')::date + 30) ORDER BY l.fecha_vencimiento`));
}

/** `vencidos`: incluye los lotes vencidos, para darlos de baja. */
export async function lotesDisponibles(idProducto: number, sucursalId = 1, vencidos = false) {
  await requerir(PERMISO_LISTA, "ver");
  const r = rows(await db.execute(sql`SELECT id, numero_lote, fecha_vencimiento::text AS fv, cantidad_actual, (fecha_vencimiento - (now() AT TIME ZONE 'America/La_Paz')::date)::int AS dias
    FROM lotes_medicamentos WHERE id_producto = ${idProducto} AND (estado = 'ACTIVO' OR (${vencidos}::boolean AND estado = 'VENCIDO')) AND cantidad_actual > 0 AND (${vencidos}::boolean OR fecha_vencimiento > (now() AT TIME ZONE 'America/La_Paz')::date) AND sucursal_id = ${sucursalId} ORDER BY numero_lote`));
  return r.map((l) => ({ id: l.id, id_lote: l.id, id_stock: l.id, numero_lote: l.numero_lote, fecha_vencimiento: l.fv, cantidad_disponible: l.cantidad_actual, dias_para_vencer: l.dias }));
}

export async function alertasVencimiento(sucursalId = 1, dias = 30) {
  await requerir(PERMISO_LISTA, "ver");
  const r = rows(await db.execute(sql`SELECT l.id, p."Nombre_comercial" AS producto, l.numero_lote, l.cantidad_actual, l.fecha_vencimiento::text AS fv, (l.fecha_vencimiento - (now() AT TIME ZONE 'America/La_Paz')::date)::int AS dias
    FROM lotes_medicamentos l JOIN productos p ON p.id = l.id_producto WHERE l.estado='ACTIVO' AND l.cantidad_actual > 0 AND l.sucursal_id = ${sucursalId}
    AND l.fecha_vencimiento BETWEEN (now() AT TIME ZONE 'America/La_Paz')::date AND (now() AT TIME ZONE 'America/La_Paz')::date + ${dias}::int ORDER BY l.fecha_vencimiento`));
  const lotes = r.map((l) => ({ id_lote: l.id, producto: l.producto, numero_lote: l.numero_lote, cantidad: l.cantidad_actual, fecha_vencimiento: l.fv, dias_restantes: l.dias, alerta: l.dias <= 7 ? "🔴 CRÍTICO" : "🟡 PRÓXIMO" }));
  return { total: lotes.length, lotes };
}
