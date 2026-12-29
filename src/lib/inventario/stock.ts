import { sql } from "drizzle-orm";
import { dbTx, type Tx } from "@/db/tx";

/**
 * Port de App\Services\StockService (Laravel). Punto único de escritura del stock.
 * - `stock.stock_total` es la fuente del stock físico por producto y sucursal.
 * - `lotes_medicamentos.cantidad_actual` es el desglose; SIN LOTE = stock_total − Σ lotes con existencia.
 * - Salida sin lote: primero SIN LOTE y luego FEFO (solo vigentes). Con lote: solo ese lote.
 * - Todo ocurre en una transacción con SELECT ... FOR UPDATE (producto → stock → lotes).
 * No toca `stock_lote` (igual que el original).
 */
export class StockException extends Error {
  constructor(message: string, public status = 422, public contexto: Record<string, unknown> = {}) { super(message); }
}

export const TIPO_INGRESO = "INGRESO";
export const TIPO_SALIDA = "SALIDA";
export const RAZONES_DESCARTE = ["vencimiento", "dano", "merma", "robo", "obsoleto", "otro"] as const;

type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
type Lote = { id: number; numero_lote: string; fecha_vencimiento: string; cantidad_actual: number; cantidad_recibida: number; costo_unitario: string | null; estado: string };
type Ctx = { producto: { id: number; codigo: string; estado: string }; stock: { id: number; stock_total: number }; lotes: Lote[] };
export type Porcion = {
  id_lote: number | null; numero_lote: string; fecha_vencimiento: string | null; costo_unitario: string | number | null; cantidad: number;
  crear?: Record<string, unknown>; sumar_recibida?: boolean;
  reactivar?: { fecha_vencimiento: string; fecha_fabricacion: string | null; costo_unitario: number };
};
export type Opciones = {
  idUsuario: number; sucursalId?: number; motivo?: string; subtipo?: string; tipoDocumento?: string | null;
  documentoReferencia?: string | null; observacion?: string | null; costoUnitario?: number | string | null;
  idCompra?: number | null; permitirInactivo?: boolean; idLote?: number | null;
  lote?: { numero_lote: string; fecha_vencimiento: string; fecha_fabricacion?: string | null; costo_unitario?: number | string | null };
  estadoLoteVacio?: string;
  /** Solo ventas, con «Vender productos vencidos» encendido. */
  venderVencidos?: boolean;
  fechaDocumento?: string | null;
};
export type ResultadoMov = {
  id_movimiento: number; id_producto: number; sucursal_id: number; tipo: string; subtipo: string | null; cantidad: number;
  stock_anterior: number; stock_posterior: number;
  porciones: { id_lote: number | null; numero_lote: string; cantidad: number }[]; advertencias: string[];
};

const rows = (r: unknown): Row[] => (r as { rows: Row[] }).rows;
const hoy = () => new Date(Date.now() - 4 * 3600_000).toISOString().slice(0, 10);
const entero = (v: unknown) => Number(v ?? 0) | 0;

function cantidadValida(c: unknown, prefijo = ""): number {
  const p = prefijo ? `${prefijo}: ` : "";
  let n: number;
  if (typeof c === "number" && Number.isInteger(c)) n = c;
  else if (typeof c === "string" && /^\d+$/.test(c.trim())) n = parseInt(c.trim(), 10);
  else throw new StockException(`${p}La cantidad debe ser un número entero.`, 422, { cantidad: c });
  if (n <= 0) throw new StockException(`${p}La cantidad debe ser mayor que 0.`, 422, { cantidad: c });
  return n;
}
function enteroConSigno(v: unknown): number {
  if (typeof v === "number" && Number.isInteger(v)) return v;
  if (typeof v === "string" && /^-?\d+$/.test(v.trim())) return parseInt(v.trim(), 10);
  throw new StockException("El ajuste debe ser un número entero.", 422, { delta: v });
}

const conExistencia = (l: Lote) => l.cantidad_actual > 0 && ["ACTIVO", "VENCIDO"].includes(l.estado);
const vencido = (l: Lote) => l.estado === "VENCIDO" || l.fecha_vencimiento < hoy();

function desglose(ctx: Ctx) {
  const ce = ctx.lotes.filter(conExistencia);
  const vigentes = ce.filter((l) => !vencido(l)).reduce((s, l) => s + l.cantidad_actual, 0);
  const conLote = ce.reduce((s, l) => s + l.cantidad_actual, 0);
  return { con_lote: conLote, sin_lote: Math.max(0, ctx.stock.stock_total - conLote), lotes_vigentes: vigentes, lotes_vencidos: conLote - vigentes };
}

async function cargarLotes(tx: Tx, idProducto: number, suc: number): Promise<Lote[]> {
  return rows(await tx.execute(sql`
    SELECT id, numero_lote, fecha_vencimiento::text AS fecha_vencimiento, cantidad_actual, cantidad_recibida,
           costo_unitario::text AS costo_unitario, upper(estado) AS estado
    FROM lotes_medicamentos WHERE id_producto = ${idProducto} AND sucursal_id = ${suc} ORDER BY id FOR UPDATE`)) as Lote[];
}

async function bloquearProducto(tx: Tx, idProducto: number, suc: number, crearStockSiFalta = false): Promise<Ctx> {
  const p = rows(await tx.execute(sql`SELECT id, codigo, estado FROM productos WHERE id = ${idProducto} FOR UPDATE`))[0];
  if (!p) throw new StockException("Producto no encontrado.", 404, { id_producto: idProducto });
  let filas = rows(await tx.execute(sql`SELECT id, stock_total FROM stock WHERE id_producto = ${idProducto} AND sucursal_id = ${suc} ORDER BY id FOR UPDATE`));
  if (filas.length > 1) throw new StockException("El producto tiene más de una fila de stock; se requiere revisión.", 409, { id_producto: idProducto });
  if (!filas[0]) {
    if (!crearStockSiFalta) throw new StockException("El producto no tiene stock registrado.", 422, { id_producto: idProducto });
    await tx.execute(sql`INSERT INTO stock (id_producto, stock_total, cantidad_disponible, sucursal_id, created_at, updated_at) VALUES (${idProducto}, 0, 0, ${suc}, now(), now())`);
    filas = rows(await tx.execute(sql`SELECT id, stock_total FROM stock WHERE id_producto = ${idProducto} AND sucursal_id = ${suc} FOR UPDATE`));
  }
  const lotes = await cargarLotes(tx, idProducto, suc);
  return { producto: p as Ctx["producto"], stock: { id: filas[0].id, stock_total: entero(filas[0].stock_total) }, lotes };
}

async function recargar(tx: Tx, ctx: Ctx, suc: number): Promise<Ctx> {
  const s = rows(await tx.execute(sql`SELECT id, stock_total FROM stock WHERE id = ${ctx.stock.id} FOR UPDATE`))[0];
  return { ...ctx, stock: { id: s.id, stock_total: entero(s.stock_total) }, lotes: await cargarLotes(tx, ctx.producto.id, suc) };
}

function exigirActivo(ctx: Ctx, o: Opciones) {
  if (o.permitirInactivo) return;
  if (String(ctx.producto.estado).toUpperCase() !== "ACTIVO")
    throw new StockException("El producto está inactivo; no admite nuevas operaciones.", 422, { id_producto: ctx.producto.id });
}
function exigirStockTotal(ctx: Ctx, cantidad: number) {
  if (ctx.stock.stock_total < cantidad) throw new StockException("Stock insuficiente.", 422, { stock_total: ctx.stock.stock_total, solicitado: cantidad });
}
function loteDelProducto(ctx: Ctx, id: number): Lote {
  const l = ctx.lotes.find((x) => x.id === id);
  if (!l) throw new StockException("El lote no existe o no pertenece al producto.", 404, { id_lote: id });
  return l;
}
const porcionLote = (l: Lote, cantidad: number): Porcion => ({ id_lote: l.id, numero_lote: l.numero_lote, fecha_vencimiento: l.fecha_vencimiento, costo_unitario: l.costo_unitario, cantidad });
const porcionSinLote = (cantidad: number, costo: number | string | null = null): Porcion => ({ id_lote: null, numero_lote: "SIN LOTE", fecha_vencimiento: null, costo_unitario: costo, cantidad });

/** Regla: todo ingreso de stock (compra, ingreso, traspaso, ajuste +) debe llevar lote con vencimiento; no se crea stock «sin lote». */
function exigirLote(o: Opciones): NonNullable<Opciones["lote"]> {
  if (!o.lote) throw new StockException("Todo ingreso de stock requiere lote: indique número de lote y fecha de vencimiento (no se admite stock sin lote).", 422);
  return o.lote;
}

function sumarALote(ctx: Ctx, cantidad: number, d: NonNullable<Opciones["lote"]>, o: Opciones): Porcion {
  const numero = String(d.numero_lote ?? "").trim();
  if (!numero || !d.fecha_vencimiento) throw new StockException("El lote requiere número y fecha de vencimiento.");
  const m = /^(\d{4}-\d{2}-\d{2})/.exec(String(d.fecha_vencimiento));
  if (!m || isNaN(Date.parse(m[1]))) throw new StockException("Fecha de vencimiento inválida.");
  const venc = m[1];
  if (venc < hoy()) throw new StockException("No se puede ingresar un lote ya vencido.", 422, { vencimiento: venc });
  const costo = d.costo_unitario ?? o.costoUnitario ?? 0;
  if (isNaN(Number(costo)) || Number(costo) < 0) throw new StockException("Costo unitario inválido.");
  const existente = ctx.lotes.find((l) => l.numero_lote === numero);
  // Un lote INACTIVO está vacío y oculto: al volver a ingresarlo toma los datos nuevos y se reactiva.
  if (existente?.estado === "INACTIVO") return { ...porcionLote({ ...existente, fecha_vencimiento: venc }, cantidad), costo_unitario: Number(costo), sumar_recibida: true, reactivar: { fecha_vencimiento: venc, fecha_fabricacion: d.fecha_fabricacion ?? null, costo_unitario: Number(costo) } };
  if (existente) {
    if (existente.fecha_vencimiento !== venc) throw new StockException("El número de lote ya existe con otra fecha de vencimiento.", 422, { lote: numero, vencimiento_existente: existente.fecha_vencimiento });
    if (existente.estado === "DESCARTADO") throw new StockException("El lote está descartado.", 422, { lote: numero });
    return { ...porcionLote(existente, cantidad), sumar_recibida: true };
  }
  return {
    id_lote: 0, numero_lote: numero, fecha_vencimiento: venc, costo_unitario: Number(costo), cantidad,
    crear: { id_producto: ctx.producto.id, id_compra: o.idCompra ?? null, numero_lote: numero, fecha_vencimiento: venc, fecha_fabricacion: d.fecha_fabricacion ?? null, cantidad_recibida: cantidad, costo_unitario: Number(costo) },
  };
}

function planSalida(ctx: Ctx, cantidad: number, idLote: number | null | undefined, incluirVencidos: boolean, vencidosAlFinal = false): Porcion[] {
  if (idLote) {
    const l = loteDelProducto(ctx, Number(idLote));
    if (!incluirVencidos && vencido(l)) throw new StockException("El lote está vencido; solo puede descartarse.", 422, { lote: l.numero_lote, vencimiento: l.fecha_vencimiento });
    if (!conExistencia(l) || l.cantidad_actual < cantidad) throw new StockException("Existencia insuficiente en el lote.", 422, { lote: l.numero_lote, disponible: l.cantidad_actual, solicitado: cantidad });
    return [porcionLote(l, cantidad)];
  }
  const porciones: Porcion[] = [];
  let pendiente = cantidad;
  const sin = desglose(ctx).sin_lote;
  if (sin > 0) { const toma = Math.min(sin, pendiente); porciones.push(porcionSinLote(toma)); pendiente -= toma; }
  if (pendiente > 0) {
    const cand = ctx.lotes.filter((l) => conExistencia(l) && (incluirVencidos || !vencido(l)))
      .sort((a, b) => (vencidosAlFinal ? Number(vencido(a)) - Number(vencido(b)) : 0) || (a.fecha_vencimiento < b.fecha_vencimiento ? -1 : a.fecha_vencimiento > b.fecha_vencimiento ? 1 : a.id - b.id));
    for (const l of cand) {
      if (pendiente <= 0) break;
      const toma = Math.min(l.cantidad_actual, pendiente);
      porciones.push(porcionLote(l, toma)); pendiente -= toma;
    }
  }
  if (pendiente > 0) {
    const r = desglose(ctx);
    throw new StockException("Stock disponible insuficiente.", 422, { solicitado: cantidad, sin_lote: r.sin_lote, lotes_vigentes: r.lotes_vigentes, lotes_vencidos: r.lotes_vencidos });
  }
  return porciones;
}

async function aplicar(tx: Tx, ctx: Ctx, suc: number, tipo: string, cantidad: number, porciones: Porcion[], o: Opciones): Promise<ResultadoMov> {
  const idProducto = ctx.producto.id;
  const antes = ctx.stock.stock_total;
  const invarianteAntes = desglose(ctx).con_lote <= antes;
  const signo = tipo === TIPO_INGRESO ? 1 : -1;

  // 1) Stock: mismo delta en ambas columnas; barrera contra negativos.
  const upd = rows(await tx.execute(sql`
    UPDATE stock SET stock_total = stock_total + ${signo * cantidad}, cantidad_disponible = cantidad_disponible + ${signo * cantidad}, updated_at = now()
    WHERE id = ${ctx.stock.id} AND (${signo} > 0 OR stock_total >= ${cantidad}) RETURNING id`));
  if (upd.length !== 1) throw new StockException("Stock insuficiente (barrera de actualización).", 409, { stock_total: antes, solicitado: cantidad });
  const despues = antes + signo * cantidad;

  // 2) Lotes
  for (const p of porciones) {
    if (p.id_lote === null) continue;
    if (p.crear) {
      const c = p.crear;
      const ins = rows(await tx.execute(sql`
        INSERT INTO lotes_medicamentos (id_producto, id_compra, numero_lote, fecha_vencimiento, fecha_fabricacion, cantidad_recibida, cantidad_actual, costo_unitario, estado, fecha_ingreso, sucursal_id, created_at, updated_at)
        VALUES (${c.id_producto as number}, ${c.id_compra as number | null}, ${c.numero_lote as string}, ${c.fecha_vencimiento as string}, ${c.fecha_fabricacion as string | null},
                ${c.cantidad_recibida as number}, ${c.cantidad_recibida as number}, ${c.costo_unitario as number}, 'ACTIVO', now(), ${suc}, now(), now()) RETURNING id`));
      p.id_lote = ins[0].id; delete p.crear;
      continue;
    }
    if (p.reactivar) await tx.execute(sql`UPDATE lotes_medicamentos SET fecha_vencimiento = ${p.reactivar.fecha_vencimiento}, fecha_fabricacion = COALESCE(${p.reactivar.fecha_fabricacion}::date, fecha_fabricacion), costo_unitario = ${p.reactivar.costo_unitario} WHERE id = ${p.id_lote}`);
    const l = rows(await tx.execute(sql`SELECT id, numero_lote, cantidad_actual, cantidad_recibida, estado FROM lotes_medicamentos WHERE id = ${p.id_lote} FOR UPDATE`))[0];
    const nuevo = entero(l.cantidad_actual) + signo * p.cantidad;
    if (nuevo < 0) throw new StockException("El lote quedaría en negativo.", 409, { lote: l.numero_lote });
    let estado: string = l.estado; let recibida = entero(l.cantidad_recibida); let descarte = false;
    if (signo > 0) {
      if (p.sumar_recibida) recibida += p.cantidad;
      if (l.estado === "AGOTADO" || l.estado === "INACTIVO") estado = "ACTIVO";
    } else if (nuevo === 0) {
      estado = o.estadoLoteVacio ?? "AGOTADO";
      descarte = estado === "DESCARTADO";
    }
    await tx.execute(sql`UPDATE lotes_medicamentos SET cantidad_actual = ${nuevo}, cantidad_recibida = ${recibida}, estado = ${estado},
      fecha_descarte = CASE WHEN ${descarte} THEN now() ELSE fecha_descarte END, updated_at = now() WHERE id = ${p.id_lote}`);
  }

  // 3) Movimiento + detalle por porción
  const unLote = porciones.length === 1 && porciones[0].id_lote !== null ? porciones[0] : null;
  const costoMov = o.costoUnitario ?? unLote?.costo_unitario ?? null;
  const mov = rows(await tx.execute(sql`
    INSERT INTO movimientos_inventario (tipo, subtipo, motivo, tipo_documento, id_producto, cantidad, stock_anterior, stock_posterior, costo_unitario,
      documento_referencia, observacion, id_usuario, id_lote, numero_lote, fecha_vencimiento_lote, fecha_documento, sucursal_id, created_at, updated_at)
    VALUES (${tipo}, ${o.subtipo ?? null}, ${(o.motivo ?? tipo.toLowerCase()).slice(0, 50)}, ${o.tipoDocumento ?? null}, ${idProducto}, ${cantidad}, ${antes}, ${despues},
      ${costoMov}, ${o.documentoReferencia ?? null}, ${o.observacion ?? null}, ${o.idUsuario}, ${unLote?.id_lote ?? null}, ${unLote?.numero_lote ?? null},
      ${unLote?.fecha_vencimiento ?? null}, ${o.fechaDocumento ?? null}, ${suc}, now(), now()) RETURNING id`));
  const idMov = mov[0].id as number;
  for (const p of porciones) {
    await tx.execute(sql`INSERT INTO detalle_movimiento (id_movimiento, id_producto, cantidad, numero_lote, fecha_vencimiento, costo_unitario, id_lote, created_at, updated_at)
      VALUES (${idMov}, ${idProducto}, ${p.cantidad}, ${p.numero_lote ?? "SIN LOTE"}, ${p.fecha_vencimiento ?? null}, ${p.costo_unitario ?? null}, ${p.id_lote}, now(), now())`);
  }

  // 4) Invariante Σ lotes ≤ stock_total
  const final = await recargar(tx, ctx, suc);
  const conLote = desglose({ ...final, stock: { ...final.stock, stock_total: despues } }).con_lote;
  const advertencias: string[] = [];
  if (conLote > despues) {
    if (invarianteAntes) throw new StockException("La operación dejaría más stock en lotes que stock total.", 409, { stock_total: despues, con_lote: conLote });
    advertencias.push(`Inconsistencia previa: Σ lotes (${conLote}) > stock_total (${despues}). No se corrigió.`);
  }
  return {
    id_movimiento: idMov, id_producto: idProducto, sucursal_id: suc, tipo, subtipo: o.subtipo ?? null, cantidad,
    stock_anterior: antes, stock_posterior: despues,
    porciones: porciones.map((p) => ({ id_lote: p.id_lote, numero_lote: p.numero_lote ?? "SIN LOTE", cantidad: p.cantidad })), advertencias,
  };
}

const suc = (o: Opciones) => o.sucursalId ?? 1;

// ── Operaciones públicas. Cada una acepta un `tx` externo para componer documentos atómicos ──
export async function ingresoTx(tx: Tx, idProducto: number, cantidad: unknown, o: Opciones): Promise<ResultadoMov> {
  const c = cantidadValida(cantidad); const s = suc(o);
  const ctx = await bloquearProducto(tx, idProducto, s, true);
  exigirActivo(ctx, o);
  const porciones = [sumarALote(ctx, c, exigirLote(o), o)];
  return aplicar(tx, ctx, s, TIPO_INGRESO, c, porciones, { ...o, subtipo: o.subtipo ?? "INGRESO", motivo: o.motivo ?? "ingreso" });
}

async function salidaBloqueada(tx: Tx, ctx: Ctx, s: number, c: number, o: Opciones) {
  exigirStockTotal(ctx, c);
  const porciones = planSalida(ctx, c, o.idLote, !!o.venderVencidos, true);
  return aplicar(tx, ctx, s, TIPO_SALIDA, c, porciones, { ...o, subtipo: o.subtipo ?? "SALIDA", motivo: o.motivo ?? "salida" });
}

export async function salidaTx(tx: Tx, idProducto: number, cantidad: unknown, o: Opciones) {
  const c = cantidadValida(cantidad); const s = suc(o);
  const ctx = await bloquearProducto(tx, idProducto, s);
  exigirActivo(ctx, o);
  return salidaBloqueada(tx, ctx, s, c, o);
}

export async function salidaDocumentoTx(tx: Tx, lineas: { id_producto: number; cantidad: unknown; id_lote?: number | null }[], o: Opciones) {
  if (!lineas.length) throw new StockException("El documento no tiene líneas.");
  const norm = lineas.map((l, i) => {
    if (!l.id_producto) throw new StockException(`Línea ${i + 1}: producto obligatorio.`);
    return { linea: i + 1, id_producto: Number(l.id_producto), cantidad: cantidadValida(l.cantidad, `Línea ${i + 1}`), id_lote: l.id_lote ?? null };
  });
  const s = suc(o);
  const ids = [...new Set(norm.map((l) => l.id_producto))].sort((a, b) => a - b);
  const ctxs = new Map<number, Ctx>();
  for (const id of ids) { const c = await bloquearProducto(tx, id, s); exigirActivo(c, o); ctxs.set(id, c); }
  const resultados: (ResultadoMov & { porciones: Porcion[] })[] = [];
  for (const l of norm) {
    try {
      const ctx = await recargar(tx, ctxs.get(l.id_producto)!, s);
      resultados.push((await salidaBloqueada(tx, ctx, s, l.cantidad, { ...o, idLote: l.id_lote })) as never);
    } catch (e) {
      if (e instanceof StockException) throw new StockException(`Línea ${l.linea}: ${e.message}`, e.status, { ...e.contexto, linea: l.linea });
      throw e;
    }
  }
  return { lineas: resultados, documento_referencia: o.documentoReferencia ?? null };
}

export async function descarteTx(tx: Tx, idProducto: number, cantidad: unknown, razon: string, o: Opciones) {
  const c = cantidadValida(cantidad); const s = suc(o);
  if (!(RAZONES_DESCARTE as readonly string[]).includes(razon)) throw new StockException("Razón de descarte inválida.", 422, { permitidas: RAZONES_DESCARTE });
  const ctx = await bloquearProducto(tx, idProducto, s);
  exigirStockTotal(ctx, c);
  let porciones: Porcion[];
  if (o.idLote) {
    const l = loteDelProducto(ctx, Number(o.idLote));
    if (l.cantidad_actual < c) throw new StockException("Existencia insuficiente en el lote.", 422, { lote: l.numero_lote, disponible: l.cantidad_actual, solicitado: c });
    porciones = [porcionLote(l, c)];
  } else {
    const sin = desglose(ctx).sin_lote;
    if (sin < c) throw new StockException("Para descartar stock con lote indique el lote. Stock SIN LOTE insuficiente.", 422, { sin_lote: sin, solicitado: c });
    porciones = [porcionSinLote(c)];
  }
  return aplicar(tx, ctx, s, TIPO_SALIDA, c, porciones, { ...o, subtipo: "DESCARTE", motivo: razon, estadoLoteVacio: "DESCARTADO" });
}

export async function devolucionTx(tx: Tx, idProducto: number, cantidad: unknown, o: Opciones) {
  const c = cantidadValida(cantidad); const s = suc(o);
  const ctx = await bloquearProducto(tx, idProducto, s);
  let porciones: Porcion[];
  if (o.idLote) {
    const l = loteDelProducto(ctx, Number(o.idLote));
    if (l.estado === "DESCARTADO") throw new StockException("No se puede devolver a un lote descartado.", 422, { lote: l.numero_lote });
    porciones = [porcionLote(l, c)];
  } else porciones = [porcionSinLote(c)];
  return aplicar(tx, ctx, s, TIPO_INGRESO, c, porciones, { ...o, subtipo: o.subtipo ?? "DEVOLUCION", motivo: o.motivo ?? "devolucion" });
}

export async function ajusteTx(tx: Tx, idProducto: number, delta: unknown, motivo: string, o: Opciones) {
  if (!motivo.trim()) throw new StockException("El ajuste requiere un motivo.");
  const e = enteroConSigno(delta);
  if (e === 0) throw new StockException("El ajuste no puede ser 0.");
  const c = Math.abs(e); const s = suc(o);
  const ctx = await bloquearProducto(tx, idProducto, s, e > 0);
  const base = { ...o, subtipo: "AJUSTE", motivo };
  if (e > 0) return aplicar(tx, ctx, s, TIPO_INGRESO, c, [sumarALote(ctx, c, exigirLote(o), o)], base);
  exigirStockTotal(ctx, c);
  return aplicar(tx, ctx, s, TIPO_SALIDA, c, planSalida(ctx, c, o.idLote, true), base);
}

export async function revertirIngresoCompraTx(tx: Tx, idProducto: number, cantidad: unknown, idLote: number | null, o: Opciones) {
  const c = cantidadValida(cantidad); const s = suc(o);
  const ctx = await bloquearProducto(tx, idProducto, s);
  exigirStockTotal(ctx, c);
  let porciones: Porcion[];
  if (idLote !== null) {
    const l = loteDelProducto(ctx, idLote);
    if (!conExistencia(l) || l.cantidad_actual < c) throw new StockException("Ya no hay suficiente stock de esta compra en el lote.", 422, { lote: l.numero_lote, disponible: l.cantidad_actual, solicitado: c });
    porciones = [porcionLote(l, c)];
  } else {
    const d = Math.max(0, desglose(ctx).sin_lote);
    if (d < c) throw new StockException("Ya no hay suficiente stock SIN LOTE de esta compra.", 422, { sin_lote: d, disponible: d, solicitado: c });
    porciones = [porcionSinLote(c)];
  }
  return aplicar(tx, ctx, s, TIPO_SALIDA, c, porciones, { ...o, subtipo: "ANULACION_COMPRA", motivo: "Anulación de compra", estadoLoteVacio: "AGOTADO" });
}

/** Lectura sin bloqueo: desglose del stock de un producto (arquitectura P1). */
export async function resumenStock(idProducto: number, sucursalId = 1) {
  return dbTx().transaction(async (tx) => {
    const st = rows(await tx.execute(sql`SELECT stock_total, cantidad_disponible FROM stock WHERE id_producto = ${idProducto} AND sucursal_id = ${sucursalId} LIMIT 1`))[0];
    const lotes = rows(await tx.execute(sql`SELECT id, numero_lote, fecha_vencimiento::text AS fecha_vencimiento, cantidad_actual, cantidad_recibida, costo_unitario::text AS costo_unitario, estado
      FROM lotes_medicamentos WHERE id_producto = ${idProducto} AND sucursal_id = ${sucursalId} ORDER BY fecha_vencimiento`)) as Lote[];
    const total = entero(st?.stock_total);
    const ctx: Ctx = { producto: { id: idProducto, codigo: "", estado: "" }, stock: { id: 0, stock_total: total }, lotes: lotes.map((l) => ({ ...l, cantidad_actual: entero(l.cantidad_actual) })) };
    const d = desglose(ctx);
    return {
      id_producto: idProducto, stock_total: total, cantidad_disponible: entero(st?.cantidad_disponible),
      con_lote: d.con_lote, sin_lote: d.sin_lote, lotes_vigentes: d.lotes_vigentes, lotes_vencidos: d.lotes_vencidos,
      vendible: d.sin_lote + d.lotes_vigentes, invariante_ok: d.con_lote <= total,
    };
  });
}

/** Ejecuta una operación en su propia transacción. */
export function enTransaccion<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
  return dbTx().transaction(fn);
}

/** Devolución a proveedor: sale del lote indicado, aunque esté vencido. */
export async function devolucionProveedorTx(tx: Tx, idProducto: number, cantidad: unknown, idLote: number, o: Opciones) {
  const c = cantidadValida(cantidad); const s = suc(o);
  const ctx = await bloquearProducto(tx, idProducto, s);
  exigirStockTotal(ctx, c);
  return aplicar(tx, ctx, s, TIPO_SALIDA, c, planSalida(ctx, c, idLote, true), { ...o, subtipo: "DEVOLUCION_PROVEEDOR", motivo: o.motivo ?? "devolucion_proveedor" });
}
