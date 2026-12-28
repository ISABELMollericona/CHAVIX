import { sql } from "drizzle-orm";
import { db } from "@/db";
import { registrarAuditoria } from "@/lib/audit";
import { HttpError, requerir } from "./acceso";
import { ajusteTx, descarteTx, devolucionTx, enTransaccion, ingresoTx, salidaDocumentoTx, salidaTx, StockException } from "./stock";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;
const rows = (r: unknown): Row[] => (r as { rows: Row[] }).rows ?? (r as Row[]);
const n = (v: unknown) => Number(v ?? 0);

// ── Lotes ────────────────────────────────────────────────────────────────────
export async function listarLotes(q: { id_producto?: string; estado?: string; page?: number }, suc = 1) {
  await requerir("inventario_lotes", "ver");
  const page = Math.max(1, q.page ?? 1);
  const w = sql`l.sucursal_id = ${suc} AND (${q.id_producto || null}::int IS NULL OR l.id_producto = ${q.id_producto || null}::int) AND (CASE WHEN ${q.estado || null}::text IS NULL THEN l.estado <> 'INACTIVO' ELSE l.estado = ${q.estado || null} END)`;
  const total = n(rows(await db.execute(sql`SELECT count(*) AS n FROM lotes_medicamentos l WHERE ${w}`))[0].n);
  const data = rows(await db.execute(sql`SELECT l.*, l.fecha_vencimiento::text AS fecha_vencimiento, l.fecha_fabricacion::text AS fecha_fabricacion,
      (l.fecha_vencimiento - (now() AT TIME ZONE 'America/La_Paz')::date)::int AS dias_para_vencer,
      json_build_object('id', p.id, 'Nombre_comercial', p."Nombre_comercial", 'codigo', p.codigo) AS producto,
      (SELECT nombre_fiscal FROM proveedores WHERE id = l.id_proveedor) AS proveedor
    FROM lotes_medicamentos l LEFT JOIN productos p ON p.id = l.id_producto WHERE ${w} ORDER BY l.fecha_vencimiento LIMIT 50 OFFSET ${(page - 1) * 50}`));
  return { success: true, data, pagination: { total, per_page: 50, current_page: page, last_page: Math.max(1, Math.ceil(total / 50)) } };
}

export async function detalleLote(id: number) {
  await requerir("inventario_lotes", "ver");
  const [l] = rows(await db.execute(sql`SELECT l.*, l.fecha_vencimiento::text AS fecha_vencimiento, (l.fecha_vencimiento - (now() AT TIME ZONE 'America/La_Paz')::date)::int AS dias FROM lotes_medicamentos l WHERE id = ${id}`));
  if (!l) throw new HttpError(404, "Lote no encontrado");
  const movimientos = rows(await db.execute(sql`SELECT * FROM movimientos_inventario WHERE id_producto = ${l.id_producto} AND documento_referencia ILIKE ${"%" + l.numero_lote + "%"} ORDER BY created_at DESC`));
  const trazabilidad = rows(await db.execute(sql`SELECT m.* FROM movimientos_inventario m WHERE m.id_lote = ${id} ORDER BY m.created_at DESC`));
  return { success: true, lote: l, movimientos, trazabilidad, dias_para_vencer: l.dias };
}

async function sinLoteDe(idProducto: number, suc: number) {
  const [r] = rows(await db.execute(sql`SELECT
    COALESCE((SELECT stock_total FROM stock WHERE id_producto = ${idProducto} AND sucursal_id = ${suc} LIMIT 1), 0)::int
    - COALESCE((SELECT sum(cantidad_actual) FROM lotes_medicamentos WHERE id_producto = ${idProducto} AND sucursal_id = ${suc} AND estado IN ('ACTIVO','VENCIDO') AND cantidad_actual > 0), 0)::int AS n`));
  return { productos: Math.max(0, Number(r.n)) };
}

export async function crearLote(b: Record<string, unknown>, req: Request, suc = 1) {
  const u = await requerir("inventario_lotes", "crear");
  for (const k of ["id_producto", "id_compra", "numero_lote", "fecha_vencimiento", "cantidad_recibida", "costo_unitario", "id_proveedor"])
    if (b[k] === undefined || b[k] === "") throw new HttpError(422, `El campo ${k.replace(/_/g, " ")} es obligatorio.`);
  const [dup] = rows(await db.execute(sql`SELECT id, estado FROM lotes_medicamentos WHERE numero_lote = ${String(b.numero_lote)} AND id_producto = ${n(b.id_producto)} AND sucursal_id = ${suc}`));
  if (dup && dup.estado !== "INACTIVO") throw new HttpError(422, "El número de lote ya ha sido registrado.");
  if (!/^\d+$/.test(String(b.cantidad_recibida)) || n(b.cantidad_recibida) < 1) throw new HttpError(422, "La cantidad recibida debe ser un entero mayor o igual a 1.");
  // Este registro no suma al stock: solo puede repartir unidades que aún no tienen lote.
  const { productos: sinLote } = await sinLoteDe(n(b.id_producto), suc);
  if (n(b.cantidad_recibida) > sinLote) throw new HttpError(422, "Para sumar existencia registre un Ingreso: este lote dejaría más unidades en lotes que en el stock.");
  const [l] = dup ? rows(await db.execute(sql`UPDATE lotes_medicamentos SET id_compra=${n(b.id_compra)}, fecha_vencimiento=${String(b.fecha_vencimiento)}, fecha_fabricacion=${(b.fecha_fabricacion as string) || null}, cantidad_recibida=cantidad_recibida+${n(b.cantidad_recibida)}, cantidad_actual=${n(b.cantidad_recibida)}, costo_unitario=${n(b.costo_unitario)}, id_proveedor=${n(b.id_proveedor)}, estado='ACTIVO', updated_at=now() WHERE id=${dup.id} RETURNING *`))
    : rows(await db.execute(sql`INSERT INTO lotes_medicamentos (id_producto,id_compra,numero_lote,fecha_vencimiento,fecha_fabricacion,cantidad_recibida,cantidad_actual,costo_unitario,id_proveedor,estado,fecha_ingreso,sucursal_id,created_at,updated_at)
    VALUES (${n(b.id_producto)},${n(b.id_compra)},${String(b.numero_lote)},${String(b.fecha_vencimiento)},${(b.fecha_fabricacion as string) || null},${n(b.cantidad_recibida)},${n(b.cantidad_recibida)},${n(b.costo_unitario)},${n(b.id_proveedor)},'ACTIVO',now(),${suc},now(),now()) RETURNING *`));
  await registrarAuditoria({ idUsuario: u.id, modulo: "inventario_lotes", tabla: "lotes_medicamentos", registroId: l.id, accion: "CREAR", despues: l, req });
  return { data: l };
}

export async function actualizarCantidadLote(id: number, b: Record<string, unknown>, req: Request) {
  const u = await requerir("inventario_lotes", "editar");
  const tipo = String(b.tipo); const motivo = String(b.motivo ?? "");
  if (!/^\d+$/.test(String(b.cantidad ?? "")) || n(b.cantidad) < 1) throw new HttpError(422, "La cantidad debe ser un entero mayor o igual a 1.");
  if (!["VENTA", "DEVOLUCION", "AJUSTE"].includes(tipo)) throw new HttpError(422, "El tipo seleccionado no es válido.");
  if (motivo.length < 5 || motivo.length > 255) throw new HttpError(422, "El motivo debe tener entre 5 y 255 caracteres.");
  if (tipo !== "VENTA") await requerir("inventario_lotes", u.can("inventario_lotes", "ajustar") ? "ajustar" : "editar");
  const [lote] = rows(await db.execute(sql`SELECT *, fecha_vencimiento::text AS fv FROM lotes_medicamentos WHERE id = ${id}`));
  if (!lote) throw new HttpError(404, "Lote no encontrado");
  // Sin esto, una devolución o un ajuste reactivaba en silencio un lote inactivado.
  if (["INACTIVO", "DESCARTADO"].includes(lote.estado)) throw new HttpError(422, `El lote está ${String(lote.estado).toLowerCase()}; no admite cambios de cantidad.`);
  const op = { idUsuario: u.id, sucursalId: lote.sucursal_id, idLote: id, motivo, observacion: motivo };
  const r = await enTransaccion((tx) => tipo === "VENTA" ? salidaTx(tx, lote.id_producto, n(b.cantidad), op)
    : tipo === "DEVOLUCION" ? devolucionTx(tx, lote.id_producto, n(b.cantidad), op)
    : ajusteTx(tx, lote.id_producto, n(b.cantidad), motivo, { ...op, lote: { numero_lote: lote.numero_lote, fecha_vencimiento: lote.fv } }));
  const [des] = rows(await db.execute(sql`SELECT * FROM lotes_medicamentos WHERE id = ${id}`));
  await registrarAuditoria({ idUsuario: u.id, modulo: "inventario_lotes", tabla: "lotes_medicamentos", registroId: id, accion: "AJUSTE_CANTIDAD_LOTE", antes: { cantidad_actual: lote.cantidad_actual }, despues: { cantidad_actual: des.cantidad_actual, tipo, cantidad: b.cantidad, motivo }, req });
  return { message: "Cantidad actualizada", data: des, movimiento: r };
}

export async function descartarLote(id: number, motivo: string, req: Request) {
  const u = await requerir("inventario_lotes", "estado");
  if (!motivo || motivo.length > 500) throw new HttpError(422, "El motivo es obligatorio (máx. 500).");
  const { antes, d } = await enTransaccion(async (tx) => {
    const [antes] = rows(await tx.execute(sql`SELECT *, fecha_vencimiento <= (now() AT TIME ZONE 'America/La_Paz')::date AS por_vencimiento FROM lotes_medicamentos WHERE id = ${id} FOR UPDATE`));
    if (!antes) throw new HttpError(404, "Lote no encontrado");
    if (antes.estado === "DESCARTADO") throw new HttpError(422, "El lote ya está descartado.");
    if (antes.estado === "INACTIVO") throw new HttpError(422, "El lote está inactivo.");
    // Las unidades que quedan salen del stock, con su movimiento en el kardex.
    if (n(antes.cantidad_actual) > 0)
      await descarteTx(tx, n(antes.id_producto), n(antes.cantidad_actual), antes.por_vencimiento ? "vencimiento" : "otro",
        { idUsuario: u.id, sucursalId: n(antes.sucursal_id) || 1, idLote: id, observacion: motivo, documentoReferencia: `LOTE#${id}` });
    const [d] = rows(await tx.execute(sql`UPDATE lotes_medicamentos SET estado='DESCARTADO', observacion=${motivo}, fecha_descarte=now(), cantidad_actual=0, updated_at=now() WHERE id=${id} RETURNING *`));
    return { antes, d };
  });
  await registrarAuditoria({ idUsuario: u.id, modulo: "inventario_lotes", tabla: "lotes_medicamentos", registroId: id, accion: "DESCARTAR", antes, despues: d, req });
  return { message: "Lote descartado", data: d };
}

export async function lotesPorVencer(dias: number, suc = 1) {
  await requerir("inventario_lotes", "ver");
  return rows(await db.execute(sql`SELECT l.*, l.fecha_vencimiento::text AS fecha_vencimiento, (l.fecha_vencimiento - (now() AT TIME ZONE 'America/La_Paz')::date)::int AS dias_para_vencer,
    json_build_object('id', p.id, 'Nombre_comercial', p."Nombre_comercial") AS producto FROM lotes_medicamentos l LEFT JOIN productos p ON p.id = l.id_producto
    WHERE l.estado NOT IN ('DESCARTADO','INACTIVO') AND l.sucursal_id = ${suc} AND l.fecha_vencimiento BETWEEN (now() AT TIME ZONE 'America/La_Paz')::date AND (now() AT TIME ZONE 'America/La_Paz')::date + ${dias}::int ORDER BY l.fecha_vencimiento`));
}
export async function lotesVencidos(suc = 1) {
  await requerir("inventario_lotes", "ver");
  return rows(await db.execute(sql`SELECT l.*, l.fecha_vencimiento::text AS fecha_vencimiento, json_build_object('id', p.id, 'Nombre_comercial', p."Nombre_comercial") AS producto
    FROM lotes_medicamentos l LEFT JOIN productos p ON p.id = l.id_producto WHERE l.fecha_vencimiento < (now() AT TIME ZONE 'America/La_Paz')::date AND l.estado NOT IN ('DESCARTADO','INACTIVO') AND l.sucursal_id = ${suc} ORDER BY l.fecha_vencimiento`));
}
export async function resumenAlertasLotes(suc = 1) {
  await requerir("inventario_lotes", "ver");
  const [r] = rows(await db.execute(sql`SELECT
    count(*) FILTER (WHERE fecha_vencimiento BETWEEN (now() AT TIME ZONE 'America/La_Paz')::date AND (now() AT TIME ZONE 'America/La_Paz')::date + 7)::int AS criticos,
    count(*) FILTER (WHERE fecha_vencimiento > (now() AT TIME ZONE 'America/La_Paz')::date + 7 AND fecha_vencimiento <= (now() AT TIME ZONE 'America/La_Paz')::date + 30)::int AS "proximosVencer",
    count(*) FILTER (WHERE fecha_vencimiento < (now() AT TIME ZONE 'America/La_Paz')::date)::int AS vencidos
    FROM lotes_medicamentos WHERE estado NOT IN ('DESCARTADO','INACTIVO') AND sucursal_id = ${suc}`));
  return { ...r, total: r.criticos + r.proximosVencer + r.vencidos };
}
export async function buscarLotes(q: string, idProducto: string | null, suc = 1) {
  return rows(await db.execute(sql`SELECT l.id, l.numero_lote, l.fecha_vencimiento::text AS fecha_vencimiento, l.cantidad_actual, p."Nombre_comercial" AS producto, l.id_producto
    FROM lotes_medicamentos l LEFT JOIN productos p ON p.id = l.id_producto WHERE l.estado='ACTIVO' AND l.sucursal_id = ${suc}
    AND (${idProducto}::int IS NULL OR l.id_producto = ${idProducto}::int) AND (${q.length >= 2 ? "%" + q + "%" : null}::text IS NULL OR l.numero_lote ILIKE ${q.length >= 2 ? "%" + q + "%" : null}) ORDER BY l.numero_lote LIMIT 15`));
}
export async function lotesCsv(suc = 1) {
  const primera = await listarLotes({}, suc);
  const r = [...primera.data];
  for (let page = 2; page <= primera.pagination.last_page; page++) r.push(...(await listarLotes({ page }, suc)).data);
  const c = (v: unknown) => { const s = String(v ?? ""); return /[;"\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  // BOM: sin él Excel muestra mal los acentos.
  return "\uFEFFProducto;Lote;Vencimiento;Cantidad;Estado\n" + r.map((l) => [l.producto?.Nombre_comercial, l.numero_lote, l.fecha_vencimiento, l.cantidad_actual, l.estado].map(c).join(";")).join("\n");
}

// ── Alertas de stock bajo ────────────────────────────────────────────────────
export async function listarAlertas(estado: string | null, suc = 1) {
  await requerir("inventario_lotes", "ver");
  return rows(await db.execute(sql`SELECT a.*, a.fecha_alerta::text AS fecha_alerta, json_build_object('id', p.id, 'Nombre_comercial', p."Nombre_comercial", 'codigo', p.codigo) AS producto
    FROM alertas_stock_bajo a LEFT JOIN productos p ON p.id = a.id_producto WHERE a.estado = ${estado || "ACTIVA"} AND a.sucursal_id = ${suc} ORDER BY a.fecha_alerta DESC`));
}
export async function generarAlertas(req: Request, suc = 1) {
  const u = await requerir("inventario_lotes", "editar");
  const prods = rows(await db.execute(sql`SELECT p.id, p.estado, COALESCE(p."Cant_min_inventario",0) AS minimo, COALESCE((SELECT sum(cantidad_disponible) FROM stock s WHERE s.id_producto=p.id AND s.sucursal_id=${suc}),0)::int AS disp
    FROM productos p WHERE p."Cant_min_inventario" > 0 OR EXISTS (SELECT 1 FROM alertas_stock_bajo a WHERE a.id_producto=p.id AND a.estado='ACTIVA' AND a.sucursal_id=${suc})`));
  let generadas = 0;
  for (const p of prods) {
    const ex = rows(await db.execute(sql`SELECT id FROM alertas_stock_bajo WHERE id_producto=${p.id} AND estado='ACTIVA' AND sucursal_id=${suc} LIMIT 1`));
    if (!ex.length) {
      if (p.estado !== "ACTIVO" || p.minimo <= 0 || p.disp > p.minimo) continue;
      await db.execute(sql`INSERT INTO alertas_stock_bajo (id_producto, stock_actual, stock_minimo, diferencia, estado, fecha_alerta, sucursal_id, created_at, updated_at) VALUES (${p.id}, ${p.disp}, ${p.minimo}, ${p.disp - p.minimo}, 'ACTIVA', now(), ${suc}, now(), now())`);
      generadas++;
    // La alerta abierta se refresca aunque el stock ya se haya repuesto o cambie el mínimo.
    } else await db.execute(sql`UPDATE alertas_stock_bajo SET stock_actual=${p.disp}, stock_minimo=${p.minimo}, diferencia=${p.disp - p.minimo}, updated_at=now() WHERE id=${ex[0].id}`);
  }
  await registrarAuditoria({ idUsuario: u.id, modulo: "inventario_lotes", tabla: "alertas_stock_bajo", accion: "GENERAR_ALERTAS", despues: { generadas }, req });
  return { message: `Se generaron ${generadas} nuevas alertas`, alertas_generadas: generadas };
}
export async function resolverAlerta(id: number, obs: string, req: Request) {
  const u = await requerir("inventario_lotes", "editar");
  const [a] = rows(await db.execute(sql`UPDATE alertas_stock_bajo SET estado='RESUELTA', observacion=${obs}, fecha_resolucion=now(), id_usuario_resolucion=${u.id}, updated_at=now() WHERE id=${id} RETURNING *`));
  if (!a) throw new HttpError(404, "Alerta no encontrada");
  await registrarAuditoria({ idUsuario: u.id, modulo: "inventario_lotes", tabla: "alertas_stock_bajo", registroId: id, accion: "RESOLVER", despues: a, req });
  return { message: "Alerta marcada como resuelta", data: a };
}
export async function estadisticasAlertas() {
  await requerir("inventario_lotes", "ver");
  const [r] = rows(await db.execute(sql`SELECT
    (SELECT count(*)::int FROM alertas_stock_bajo WHERE estado='ACTIVA') AS total_activas,
    (SELECT count(*)::int FROM alertas_stock_bajo WHERE estado='ACTIVA' AND stock_actual <= stock_minimo) AS total_criticas,
    (SELECT count(DISTINCT id_producto)::int FROM alertas_stock_bajo WHERE estado='ACTIVA') AS productos_afectados,
    (SELECT count(*)::int FROM productos WHERE "Cant_min_inventario" > 0) AS total_productos_stock_minimo,
    (SELECT count(*)::int FROM alertas_stock_bajo WHERE estado='RESUELTA' AND (fecha_resolucion - interval '4 hours')::date = (now() AT TIME ZONE 'America/La_Paz')::date) AS resueltas_hoy`));
  return r;
}
export async function alertasCriticas() {
  await requerir("inventario_lotes", "ver");
  return rows(await db.execute(sql`SELECT a.*, json_build_object('id', p.id, 'Nombre_comercial', p."Nombre_comercial") AS producto FROM alertas_stock_bajo a LEFT JOIN productos p ON p.id=a.id_producto
    WHERE a.estado='ACTIVA' AND (a.stock_actual <= a.stock_minimo OR a.stock_actual < 5) ORDER BY a.stock_actual`));
}
export async function reporteAlertas(estado: string | null) {
  await requerir("inventario_lotes", "ver");
  const al = rows(await db.execute(sql`SELECT a.*, json_build_object('id', p.id, 'Nombre_comercial', p."Nombre_comercial") AS producto FROM alertas_stock_bajo a LEFT JOIN productos p ON p.id=a.id_producto WHERE (${estado}::text IS NULL OR a.estado=${estado}) ORDER BY a.fecha_alerta DESC`));
  const por: Record<string, number> = {}; al.forEach((a) => (por[a.estado] = (por[a.estado] ?? 0) + 1));
  return { total: al.length, por_estado: por, alertas: al };
}
export async function lotesProximosPeriodo(periodo: string, suc = 1) {
  await requerir("inventario_lotes", "ver");
  const dias = ({ "7": 7, "30": 30, "60": 60, "90": 90, "150": 150 } as Record<string, number>)[periodo] ?? 30;
  const prox = rows(await db.execute(sql`SELECT l.*, l.fecha_vencimiento::text AS fecha_vencimiento, json_build_object('id', p.id, 'Nombre_comercial', p."Nombre_comercial") AS producto, (SELECT nombre_fiscal FROM proveedores WHERE id = l.id_proveedor) AS proveedor FROM lotes_medicamentos l LEFT JOIN productos p ON p.id=l.id_producto
    WHERE l.estado='ACTIVO' AND l.cantidad_actual > 0 AND l.sucursal_id = ${suc} AND l.fecha_vencimiento > (now() AT TIME ZONE 'America/La_Paz')::date AND l.fecha_vencimiento <= (now() AT TIME ZONE 'America/La_Paz')::date + ${dias}::int ORDER BY l.fecha_vencimiento`));
  const ven = rows(await db.execute(sql`SELECT l.*, l.fecha_vencimiento::text AS fecha_vencimiento, json_build_object('id', p.id, 'Nombre_comercial', p."Nombre_comercial") AS producto, (SELECT nombre_fiscal FROM proveedores WHERE id = l.id_proveedor) AS proveedor FROM lotes_medicamentos l LEFT JOIN productos p ON p.id=l.id_producto
    WHERE l.estado='ACTIVO' AND l.cantidad_actual > 0 AND l.sucursal_id = ${suc} AND l.fecha_vencimiento <= (now() AT TIME ZONE 'America/La_Paz')::date ORDER BY l.fecha_vencimiento DESC`));
  return { success: true, data: prox, vencidos: ven, periodo, dias, total_proximos: prox.length, total_vencidos: ven.length };
}

// ── ABC ──────────────────────────────────────────────────────────────────────
export async function generarAbc(dias: number, req?: Request) {
  const u = await requerir("reportes_inventario", "editar");
  const ventas = rows(await db.execute(sql`SELECT d.id_producto, sum(d.cantidad)::int AS cantidad, sum(COALESCE(d.subtotal, d.cantidad * d.precio_unitario)) AS monto
    FROM detalle_factura d JOIN facturas f ON f.id = d.id_factura WHERE (COALESCE(f.fecha_emision, f.fecha) - interval '4 hours')::date >= (now() AT TIME ZONE 'America/La_Paz')::date - ${dias}::int AND d.precio_unitario IS NOT NULL AND d.precio_unitario > 0 AND COALESCE(f.estado, 'EMITIDA') <> 'ANULADA'
    GROUP BY d.id_producto ORDER BY monto DESC`));
  const total = ventas.reduce((s, v) => s + Number(v.monto), 0);
  let acum = 0, gen = 0;
  // Lo que ya no vendió en el periodo queda inactivo (no se borra).
  await db.execute(sql`UPDATE clasificacion_abc SET activo=false, updated_at=now() WHERE activo`);
  if (total > 0) for (const v of ventas) {
    const [p] = rows(await db.execute(sql`SELECT p."Precio_compra" AS pc, COALESCE((SELECT sum(stock_total) FROM stock WHERE id_producto=p.id),0)::int AS st FROM productos p WHERE id=${v.id_producto}`));
    if (!p) continue;
    const pct = (Number(v.monto) / total) * 100; acum += pct;
    // El que más vende es siempre A, aunque él solo pase del 80 %.
    const cl = gen === 0 || acum <= 80 ? "A" : acum <= 95 ? "B" : "C";
    const inv = p.st * Number(p.pc ?? 0);
    await db.execute(sql`INSERT INTO clasificacion_abc (id_producto, clasificacion, monto_total_vendido, cantidad_vendida, porcentaje_ventas, valor_inventario, fecha_calculo, created_at, updated_at)
      VALUES (${v.id_producto}, ${cl}, ${v.monto}, ${v.cantidad}, ${pct}, ${inv}, (now() AT TIME ZONE 'America/La_Paz')::date, now(), now())
      ON CONFLICT (id_producto) DO UPDATE SET clasificacion=EXCLUDED.clasificacion, monto_total_vendido=EXCLUDED.monto_total_vendido, cantidad_vendida=EXCLUDED.cantidad_vendida,
      activo=true, porcentaje_ventas=EXCLUDED.porcentaje_ventas, valor_inventario=EXCLUDED.valor_inventario, fecha_calculo=EXCLUDED.fecha_calculo, updated_at=now()`);
    gen++;
  }
  await registrarAuditoria({ idUsuario: u.id, modulo: "reportes_inventario", tabla: "clasificacion_abc", accion: "GENERAR_ABC", despues: { dias, clasificados: gen }, req });
  return gen;
}
export async function listarAbc(f: { clasificacion?: string; monto_minimo?: string; monto_maximo?: string; page?: number; todos?: string }) {
  await requerir("reportes_inventario", "ver");
  const [c] = rows(await db.execute(sql`SELECT count(*)::int AS n FROM clasificacion_abc`));
  if (c.n === 0) await generarAbc(90);
  const cl = f.clasificacion ? f.clasificacion.toUpperCase() : null; const page = Math.max(1, f.page ?? 1);
  const w = sql`c.activo AND (${cl}::text IS NULL OR c.clasificacion=${cl}) AND (${f.monto_minimo ?? null}::numeric IS NULL OR c.monto_total_vendido >= ${f.monto_minimo ?? null}::numeric) AND (${f.monto_maximo ?? null}::numeric IS NULL OR c.monto_total_vendido <= ${f.monto_maximo ?? null}::numeric)`;
  const total = rows(await db.execute(sql`SELECT count(*)::int AS n FROM clasificacion_abc c WHERE ${w}`))[0].n;
  const data = rows(await db.execute(sql`SELECT c.*, json_build_object('id', p.id, 'Nombre_comercial', p."Nombre_comercial", 'nombre_comercial', p."Nombre_comercial") AS producto FROM clasificacion_abc c LEFT JOIN productos p ON p.id=c.id_producto WHERE ${w} ORDER BY c.monto_total_vendido DESC LIMIT ${f.todos ? null : 100}::int OFFSET ${f.todos ? 0 : (page - 1) * 100}`));
  return { data, total, per_page: f.todos ? total : 100, current_page: f.todos ? 1 : page };
}
export async function estadisticasAbc() {
  await requerir("reportes_inventario", "ver");
  const st = rows(await db.execute(sql`SELECT clasificacion, count(*)::int AS cantidad, COALESCE(sum(monto_total_vendido),0)::float AS ventas, COALESCE(sum(valor_inventario),0)::float AS inventario FROM clasificacion_abc WHERE activo GROUP BY clasificacion`));
  const tv = st.reduce((s, x) => s + x.ventas, 0), ti = st.reduce((s, x) => s + x.inventario, 0);
  const g = (k: string) => { const x = st.find((r) => r.clasificacion === k); return { cantidad: x?.cantidad ?? 0, ventas: x?.ventas ?? 0, porcentaje_ventas: tv > 0 ? Math.round(((x?.ventas ?? 0) / tv) * 10000) / 100 : 0, inventario: x?.inventario ?? 0 }; };
  return { clase_a: g("A"), clase_b: g("B"), clase_c: g("C"), total_productos: st.reduce((s, x) => s + x.cantidad, 0), total_ventas: tv, total_inventario: ti };
}
export async function abcPorId(id: number) {
  await requerir("reportes_inventario", "ver");
  const [r] = rows(await db.execute(sql`SELECT c.*, json_build_object('id', p.id, 'Nombre_comercial', p."Nombre_comercial") AS producto FROM clasificacion_abc c LEFT JOIN productos p ON p.id=c.id_producto WHERE c.id=${id} AND c.activo`));
  if (!r) throw new HttpError(404, "No encontrado");
  return r;
}
export async function abcAtencion() {
  await requerir("reportes_inventario", "ver");
  const p = rows(await db.execute(sql`SELECT p.*, c.monto_total_vendido FROM clasificacion_abc c JOIN productos p ON p.id=c.id_producto
    WHERE c.activo AND c.clasificacion='A' AND COALESCE(p.estado,'ACTIVO') <> 'INACTIVO' AND COALESCE((SELECT sum(stock_total) FROM stock WHERE id_producto=p.id),0) <= p."Cant_min_inventario"`));
  return { productos_criticos: p.length, productos: p };
}
export async function abcCsv(clasificacion?: string) {
  const r = (await listarAbc({ clasificacion, todos: "1" })).data;
  const txt = (v: string) => (/[;"\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  // BOM: sin él Excel muestra mal las tildes.
  return "\uFEFFProducto;Clasificación;Monto Vendido;Cantidad;Porcentaje;Valor Inventario\n" + r.map((i) => `${txt(i.producto?.nombre_comercial ?? "N/A")};${i.clasificacion};${Number(i.monto_total_vendido).toFixed(2)};${i.cantidad_vendida};${Number(i.porcentaje_ventas).toFixed(2)}%;${Number(i.valor_inventario).toFixed(2)}`).join("\n");
}

// ── Sugerencias de reorden ───────────────────────────────────────────────────
const MOD_R = "compras_pedidos";
export async function listarSugerencias(f: { estado?: string; id_producto?: string; fecha_desde?: string; fecha_hasta?: string; page?: number }) {
  await requerir(MOD_R, "ver");
  const page = Math.max(1, f.page ?? 1);
  const w = sql`(${f.estado || "PENDIENTE"} = 'TODAS' OR s.estado = ${f.estado || "PENDIENTE"}) AND (${f.id_producto || null}::int IS NULL OR s.id_producto=${f.id_producto || null}::int) AND (${f.fecha_desde || null}::date IS NULL OR s.created_at::date >= ${f.fecha_desde || null}::date) AND (${f.fecha_hasta || null}::date IS NULL OR s.created_at::date <= ${f.fecha_hasta || null}::date)`;
  const total = rows(await db.execute(sql`SELECT count(*)::int AS n FROM sugerencias_reorden s WHERE ${w}`))[0].n;
  const data = rows(await db.execute(sql`SELECT s.*, json_build_object('id', p.id, 'Nombre_comercial', p."Nombre_comercial") AS producto, pr.nombre_fiscal AS proveedor FROM sugerencias_reorden s LEFT JOIN productos p ON p.id=s.id_producto LEFT JOIN proveedores pr ON pr.id=s.id_proveedor_principal WHERE ${w} ORDER BY s.created_at DESC LIMIT 50 OFFSET ${(page - 1) * 50}`));
  return { data, total, per_page: 50, current_page: page };
}
export async function estadisticasReorden() {
  await requerir(MOD_R, "ver");
  const [r] = rows(await db.execute(sql`SELECT count(*) FILTER (WHERE estado='PENDIENTE')::int AS total_pendientes, COALESCE(sum(costo_total_sugerido) FILTER (WHERE estado='PENDIENTE'),0)::float AS costo_total_sugerido,
    count(*) FILTER (WHERE estado='PROCESADA')::int AS total_procesadas, count(*) FILTER (WHERE estado='RECHAZADA')::int AS total_rechazadas FROM sugerencias_reorden`));
  return r;
}
export async function reporteReorden() {
  await requerir(MOD_R, "ver");
  const por = rows(await db.execute(sql`SELECT estado, count(*)::int AS count FROM sugerencias_reorden GROUP BY estado`));
  const e = await estadisticasReorden();
  return { total: por.reduce((s, x) => s + x.count, 0), por_estado: por, costo_total_pendiente: e.costo_total_sugerido };
}
export async function generarSugerencias(req: Request, suc = 1) {
  const u = await requerir(MOD_R, "editar");
  const ps = rows(await db.execute(sql`SELECT p.id, p."Cant_min_inventario" AS mn, p."Cant_max_inventario" AS mx, COALESCE(p."Precio_compra",0)::float AS costo,
    COALESCE((SELECT stock_total FROM stock WHERE id_producto=p.id AND sucursal_id=${suc} LIMIT 1),0)::int AS st,
    (SELECT id_proveedor FROM producto_proveedor WHERE id_producto=p.id AND es_principal = true AND activo = true LIMIT 1) AS prov
    FROM productos p WHERE p."Cant_min_inventario" > 0`));
  let g = 0;
  for (const p of ps) {
    if (p.st >= p.mx || !p.prov) continue;
    if (rows(await db.execute(sql`SELECT 1 FROM sugerencias_reorden WHERE id_producto=${p.id} AND estado='PENDIENTE' AND sucursal_id=${suc}`)).length) continue;
    const cant = p.mx - p.st;
    await db.execute(sql`INSERT INTO sugerencias_reorden (id_producto, stock_actual, stock_minimo, stock_maximo, cantidad_sugerida, costo_unitario, costo_total_sugerido, id_proveedor_principal, estado, fecha_sugerencia, sucursal_id, created_at, updated_at)
      VALUES (${p.id}, ${p.st}, ${p.mn}, ${p.mx}, ${cant}, ${p.costo}, ${cant * p.costo}, ${p.prov}, 'PENDIENTE', now(), ${suc}, now(), now())`);
    g++;
  }
  await registrarAuditoria({ idUsuario: u.id, modulo: MOD_R, tabla: "sugerencias_reorden", accion: "GENERAR", despues: { generadas: g }, req });
  return { message: "Se generaron sugerencias de reorden", sugerencias_generadas: g };
}
export async function sugerenciaPorId(id: number) {
  await requerir(MOD_R, "ver");
  const [s] = rows(await db.execute(sql`SELECT * FROM sugerencias_reorden WHERE id=${id}`));
  if (!s) throw new HttpError(404, "Sugerencia no encontrada");
  return s;
}
export async function aceptarSugerencia(id: number, cantidad: number | null, req: Request) {
  const u = await requerir(MOD_R, "editar");
  const s = await sugerenciaPorId(id);
  if (s.estado !== "PENDIENTE") throw new HttpError(400, "Sugerencia ya procesada");
  const cant = Number(cantidad ?? s.cantidad_sugerida);
  if (!Number.isInteger(cant) || cant < 1) throw new HttpError(422, "La cantidad debe ser un entero mayor o igual a 1.");
  const total = cant * Number(s.costo_unitario);
  if (!Number.isFinite(total)) throw new HttpError(422, "No se pudo calcular el total del pedido.");
  // Pedido, detalle y estado de la sugerencia en una sola transacción: si algo falla no queda nada a medias.
  const ped = await enTransaccion(async (tx) => {
    const [act] = rows(await tx.execute(sql`SELECT estado FROM sugerencias_reorden WHERE id=${id} FOR UPDATE`));
    if (act.estado !== "PENDIENTE") throw new HttpError(400, "Sugerencia ya procesada");
    const [p] = rows(await tx.execute(sql`INSERT INTO pedidos (fecha, id_proveedor, proveedor, total, descuento, sucursal_id, created_at, updated_at)
      VALUES (now(), ${s.id_proveedor_principal}, (SELECT nombre_fiscal FROM proveedores WHERE id=${s.id_proveedor_principal}), ${total}, 0, ${s.sucursal_id}, now(), now()) RETURNING id`));
    await tx.execute(sql`INSERT INTO detalle_pedidos (pedido_id, id_producto, nombre_producto, codigo_barras, cantidad, precio_unitario, precio_total, precio_venta, created_at, updated_at)
      SELECT ${p.id}, id, "Nombre_comercial", "Cod_barrras", ${cant}, ${s.costo_unitario}, ${total}, COALESCE("Precio_venta", 0), now(), now() FROM productos WHERE id=${s.id_producto}`);
    await tx.execute(sql`UPDATE sugerencias_reorden SET estado='PROCESADA', cantidad_sugerida=${cant}, costo_total_sugerido=${total}, id_orden_compra=${p.id}, fecha_procesamiento=now(), updated_at=now() WHERE id=${id}`);
    return p;
  });
  await registrarAuditoria({ idUsuario: u.id, modulo: MOD_R, tabla: "sugerencias_reorden", registroId: id, accion: "ACEPTAR", antes: s, despues: { pedido: ped.id, cantidad: cant }, req });
  return { message: "Pedido creado exitosamente", pedido_id: ped.id };
}
export async function rechazarSugerencia(id: number, razon: string, req: Request) {
  const u = await requerir(MOD_R, "editar");
  const s = await sugerenciaPorId(id);
  if (s.estado !== "PENDIENTE") throw new HttpError(400, "Sugerencia ya procesada");
  await db.execute(sql`UPDATE sugerencias_reorden SET estado='RECHAZADA', razon_rechazo=${razon}, fecha_rechazo=now(), updated_at=now() WHERE id=${id}`);
  await registrarAuditoria({ idUsuario: u.id, modulo: MOD_R, tabla: "sugerencias_reorden", registroId: id, accion: "RECHAZAR", antes: s, despues: { razon }, req });
  return { message: "Sugerencia rechazada" };
}
export async function actualizarSugerencia(id: number, cantidad: number, req: Request) {
  const u = await requerir(MOD_R, "editar");
  if (!Number.isInteger(cantidad) || cantidad < 1) throw new HttpError(422, "La cantidad sugerida debe ser al menos 1.");
  const s = await sugerenciaPorId(id);
  if (s.estado !== "PENDIENTE") throw new HttpError(400, "Solo se pueden modificar sugerencias pendientes");
  const [d] = rows(await db.execute(sql`UPDATE sugerencias_reorden SET cantidad_sugerida=${cantidad}, costo_total_sugerido=${cantidad * Number(s.costo_unitario)}, updated_at=now() WHERE id=${id} RETURNING *`));
  await registrarAuditoria({ idUsuario: u.id, modulo: MOD_R, tabla: "sugerencias_reorden", registroId: id, accion: "ACTUALIZAR", antes: s, despues: d, req });
  return { message: "Sugerencia actualizada", data: d };
}

// ── Traspasos ────────────────────────────────────────────────────────────────
const MOD_T = "inventario_traspasos";
export async function listarTraspasos(estado: string | null, suc: number | null) {
  await requerir(MOD_T, "ver");
  const t = rows(await db.execute(sql`SELECT t.*, t.fecha_envio::text AS fecha_envio, so.nombre AS origen_nombre, sd.nombre AS destino_nombre FROM traspasos t
    LEFT JOIN sucursales so ON so.id=t.sucursal_origen_id LEFT JOIN sucursales sd ON sd.id=t.sucursal_destino_id
    WHERE (${suc}::int IS NULL OR t.sucursal_origen_id=${suc} OR t.sucursal_destino_id=${suc}) AND (${estado && estado !== "TODOS" ? estado : null}::text IS NULL OR t.estado=${estado && estado !== "TODOS" ? estado : null}) ORDER BY t.id DESC LIMIT 300`));
  for (const x of t) {
    x.detalles = rows(await db.execute(sql`SELECT d.*, p."Nombre_comercial" AS producto FROM detalle_traspasos d LEFT JOIN productos p ON p.id=d.id_producto WHERE d.id_traspaso=${x.id}`));
    x.puede_recibir = x.estado === "EN_TRANSITO" && (suc === null || suc === x.sucursal_destino_id);
    x.puede_cancelar = x.estado === "EN_TRANSITO" && (suc === null || suc === x.sucursal_origen_id);
  }
  return t;
}
export async function productosTraspaso(q: string, suc: number) {
  await requerir(MOD_T, "ver");
  const like = q ? `%${q}%` : null;
  return rows(await db.execute(sql`SELECT p.id, p."Nombre_comercial" AS nombre, s.stock_total AS existencia FROM productos p JOIN stock s ON s.id_producto=p.id AND s.sucursal_id=${suc}
    WHERE s.stock_total > 0 AND p.estado IN ('ACTIVO','1') AND (${like}::text IS NULL OR p."Nombre_comercial" ILIKE ${like} OR p."Cod_barrras" ILIKE ${like}) ORDER BY p."Nombre_comercial" LIMIT 30`));
}
export async function sucursalesDestino(origen: number) {
  await requerir(MOD_T, "ver");
  return rows(await db.execute(sql`SELECT id, nombre, tipo FROM sucursales WHERE COALESCE(estado, 1) = 1 AND id <> ${origen} ORDER BY id`));
}
export async function crearTraspaso(b: Record<string, unknown>, origen: number, req: Request) {
  const u = await requerir(MOD_T, "crear");
  const destino = n(b.sucursal_destino_id);
  const items = Array.isArray(b.productos) ? (b.productos as Row[]) : [];
  if (!destino) throw new HttpError(422, "La sucursal destino es obligatoria.");
  if (!items.length) throw new HttpError(422, "Debe enviar al menos un producto.");
  if (origen === destino) throw new HttpError(422, "El destino debe ser otra sucursal.");
  const [d] = rows(await db.execute(sql`SELECT id, estado FROM sucursales WHERE id=${destino}`));
  if (!d || n(d.estado ?? 1) !== 1) throw new HttpError(422, "La sucursal destino no está activa.");
  const id = await enTransaccion(async (tx) => {
    const [t] = rows(await tx.execute(sql`INSERT INTO traspasos (sucursal_origen_id, sucursal_destino_id, id_usuario, estado, observacion, fecha_envio, created_at, updated_at) VALUES (${origen}, ${destino}, ${u.id}, 'EN_TRANSITO', ${(b.observacion as string) ?? null}, now(), now(), now()) RETURNING id`));
    const sal = await salidaDocumentoTx(tx, items.map((i) => ({ id_producto: n(i.id_producto), cantidad: String(i.cantidad), id_lote: i.id_lote ? n(i.id_lote) : null })),
      { idUsuario: u.id, sucursalId: origen, subtipo: "TRASPASO_SALIDA", motivo: "traspaso", documentoReferencia: `TRASPASO #${t.id}`, observacion: `Envío a ${destino}` });
    for (const l of sal.lineas) for (const p of l.porciones) {
      if (!p.id_lote) throw new StockException(`El producto #${l.id_producto} tiene ${p.cantidad} unidades sin lote: regularícelas (Inventario → Stock sin lote) o elija un lote antes de traspasar.`, 422, { id_producto: l.id_producto });
      const [lt] = p.id_lote ? rows(await tx.execute(sql`SELECT fecha_vencimiento::text AS fv FROM lotes_medicamentos WHERE id=${p.id_lote}`)) : [null];
      await tx.execute(sql`INSERT INTO detalle_traspasos (id_traspaso, id_producto, cantidad, id_lote, numero_lote, fecha_vencimiento) VALUES (${t.id}, ${l.id_producto}, ${p.cantidad}, ${p.id_lote}, ${p.id_lote ? p.numero_lote : null}, ${lt?.fv ?? null})`);
    }
    return t.id as number;
  });
  await registrarAuditoria({ idUsuario: u.id, modulo: MOD_T, tabla: "traspasos", registroId: id, accion: "CREAR", despues: { origen, destino, items }, req });
  return { message: `Traspaso #${id} enviado. Queda en tránsito hasta que la sucursal destino lo reciba.`, id };
}
export async function confirmarTraspaso(id: number, suc: number, esAdmin: boolean, req: Request) {
  const u = await requerir(MOD_T, "editar");
  const [t] = rows(await db.execute(sql`SELECT * FROM traspasos WHERE id=${id}`));
  if (!t) throw new HttpError(404, "Traspaso no encontrado");
  if (t.estado !== "EN_TRANSITO") throw new HttpError(422, `El traspaso ya fue ${String(t.estado).toLowerCase()}.`);
  if (suc !== t.sucursal_destino_id && !esAdmin) throw new HttpError(403, "Solo la sucursal destino puede recibir el traspaso.");
  await enTransaccion(async (tx) => {
    const [b] = rows(await tx.execute(sql`SELECT estado FROM traspasos WHERE id=${id} FOR UPDATE`));
    if (b.estado !== "EN_TRANSITO") throw new StockException("El traspaso ya fue procesado.", 409);
    for (const d of rows(await tx.execute(sql`SELECT *, fecha_vencimiento::text AS fv FROM detalle_traspasos WHERE id_traspaso=${id}`))) {
      const costo = d.id_lote ? rows(await tx.execute(sql`SELECT costo_unitario FROM lotes_medicamentos WHERE id=${d.id_lote}`))[0]?.costo_unitario : null;
      await ingresoTx(tx, d.id_producto, d.cantidad, { idUsuario: u.id, sucursalId: t.sucursal_destino_id, subtipo: "TRASPASO_ENTRADA", motivo: "traspaso", documentoReferencia: `TRASPASO #${id}`,
        observacion: `Recepción desde ${t.sucursal_origen_id}`, permitirInactivo: true,
        lote: d.id_lote && d.numero_lote ? { numero_lote: d.numero_lote, fecha_vencimiento: d.fv, costo_unitario: costo ?? 0 } : undefined });
    }
    await tx.execute(sql`UPDATE traspasos SET estado='RECIBIDO', fecha_recepcion=now(), id_usuario_recibe=${u.id}, updated_at=now() WHERE id=${id}`);
  });
  await registrarAuditoria({ idUsuario: u.id, modulo: MOD_T, tabla: "traspasos", registroId: id, accion: "RECIBIR", antes: t, despues: { estado: "RECIBIDO" }, req });
  return { message: `Traspaso #${id} recibido. El stock ya está disponible en esta sucursal.` };
}
export async function cancelarTraspaso(id: number, suc: number, esAdmin: boolean, req: Request) {
  const u = await requerir(MOD_T, "editar");
  const [t] = rows(await db.execute(sql`SELECT * FROM traspasos WHERE id=${id}`));
  if (!t) throw new HttpError(404, "Traspaso no encontrado");
  if (t.estado !== "EN_TRANSITO") throw new HttpError(422, "Solo se puede cancelar un traspaso en tránsito.");
  if (suc !== t.sucursal_origen_id && !esAdmin) throw new HttpError(403, "Solo la sucursal de origen puede cancelar el traspaso.");
  await enTransaccion(async (tx) => {
    const [b] = rows(await tx.execute(sql`SELECT estado FROM traspasos WHERE id=${id} FOR UPDATE`));
    if (b.estado !== "EN_TRANSITO") throw new StockException("El traspaso ya fue procesado.", 409);
    for (const d of rows(await tx.execute(sql`SELECT * FROM detalle_traspasos WHERE id_traspaso=${id}`)))
      await devolucionTx(tx, d.id_producto, d.cantidad, { idUsuario: u.id, sucursalId: t.sucursal_origen_id, subtipo: "TRASPASO_CANCELADO", motivo: "traspaso cancelado", documentoReferencia: `TRASPASO #${id}`, observacion: "Traspaso cancelado", idLote: d.id_lote });
    await tx.execute(sql`UPDATE traspasos SET estado='CANCELADO', updated_at=now() WHERE id=${id}`);
  });
  await registrarAuditoria({ idUsuario: u.id, modulo: MOD_T, tabla: "traspasos", registroId: id, accion: "CANCELAR", antes: t, despues: { estado: "CANCELADO" }, req });
  return { message: `Traspaso #${id} cancelado. El stock volvió a la sucursal de origen.` };
}

// ── Stock sin lote / mixto ───────────────────────────────────────────────────
export async function stockSinLote(q: string, todos: boolean, mixto: boolean, suc = 1) {
  await requerir("inventario_lotes", "ver");
  const like = q ? `%${q}%` : null;
  const r = rows(await db.execute(sql`SELECT p.id, p."Nombre_comercial", p."Nombre_generico", p."Concentracion", p."Presentacion", p."Precio_venta", m.nombre AS marca, s.stock_total,
      COALESCE(ls.en_lotes,0)::int AS en_lotes, (s.stock_total - COALESCE(ls.en_lotes,0))::int AS sin_lote
    FROM stock s JOIN productos p ON p.id=s.id_producto LEFT JOIN marca m ON m.id=p.id_marca
    LEFT JOIN (SELECT id_producto, sum(cantidad_actual) AS en_lotes FROM lotes_medicamentos WHERE estado IN ('ACTIVO','VENCIDO') AND cantidad_actual>0 AND sucursal_id=${suc} GROUP BY id_producto) ls ON ls.id_producto=s.id_producto
    WHERE s.sucursal_id=${suc} AND (${todos} OR s.stock_total > COALESCE(ls.en_lotes,0)) AND (${!mixto} OR COALESCE(ls.en_lotes,0) > 0)
    AND (${like}::text IS NULL OR p."Nombre_comercial" ILIKE ${like} OR p."Nombre_generico" ILIKE ${like}) ORDER BY sin_lote DESC, p."Nombre_comercial"`));
  return { total: r.length, productos: r };
}
export async function lotesDeProducto(idProducto: number, suc = 1) {
  await requerir("inventario_lotes", "ver");
  return { lotes: rows(await db.execute(sql`SELECT id, numero_lote, fecha_vencimiento::text AS fecha_vencimiento, fecha_fabricacion::text AS fecha_fabricacion, costo_unitario, cantidad_actual, estado, observacion FROM lotes_medicamentos WHERE id_producto=${idProducto} AND estado NOT IN ('DESCARTADO','INACTIVO') AND sucursal_id=${suc} ORDER BY fecha_vencimiento`)) };
}
export async function regularizarLote(idProducto: number, b: Record<string, unknown>, req: Request, suc = 1) {
  const u = await requerir("inventario_lotes", "editar");
  if (!String(b.numero_lote ?? "").trim()) throw new HttpError(422, "El número de lote es obligatorio.");
  if (!/^\d+$/.test(String(b.cantidad ?? "")) || n(b.cantidad) < 1) throw new HttpError(422, "La cantidad debe ser un entero mayor o igual a 1.");
  if (!b.fecha_vencimiento) throw new HttpError(422, "La fecha de vencimiento es obligatoria.");
  const res = await enTransaccion(async (tx) => {
    const [p] = rows(await tx.execute(sql`SELECT id, "Precio_compra" FROM productos WHERE id=${idProducto} FOR UPDATE`));
    if (!p) throw new HttpError(404, "Producto no encontrado.");
    const [st] = rows(await tx.execute(sql`SELECT stock_total FROM stock WHERE id_producto=${idProducto} AND sucursal_id=${suc} FOR UPDATE`));
    const lotes = rows(await tx.execute(sql`SELECT *, fecha_vencimiento::text AS fv FROM lotes_medicamentos WHERE id_producto=${idProducto} AND sucursal_id=${suc} FOR UPDATE`));
    const enLotes = lotes.filter((l) => l.cantidad_actual > 0 && ["ACTIVO", "VENCIDO"].includes(l.estado)).reduce((a, l) => a + l.cantidad_actual, 0);
    const sin = n(st?.stock_total) - enLotes;
    if (sin <= 0) throw new HttpError(422, "Este producto ya no tiene stock sin lote pendiente (puede que ya se haya regularizado).");
    const cant = n(b.cantidad);
    if (cant < 1 || cant > sin) throw new HttpError(422, `Solo hay ${sin} unidades sin lote; no se pueden mover ${cant}.`);
    const numero = String(b.numero_lote).trim();
    const fabricacion = (b.fecha_fabricacion as string) || null;
    const nota = b.observacion ? String(b.observacion) : "";
    const costo = b.costo_unitario === undefined || b.costo_unitario === "" || b.costo_unitario === null ? null : Number(b.costo_unitario);
    if (costo !== null && !(costo >= 0)) throw new HttpError(422, "El costo unitario no es válido.");
    const vence = String(b.fecha_vencimiento).slice(0, 10);
    const ex = lotes.find((l) => l.numero_lote === numero);
    let idLote: number;
    if (ex && ex.estado === "INACTIVO") {
      await tx.execute(sql`UPDATE lotes_medicamentos SET fecha_vencimiento=${vence}, fecha_fabricacion=${fabricacion}, costo_unitario=${costo ?? p.Precio_compra ?? 0}, observacion=${"Regularización (stock sin lote)" + (nota ? " — " + nota : "")}, cantidad_actual=${cant}, cantidad_recibida=cantidad_recibida+${cant}, estado='ACTIVO', updated_at=now() WHERE id=${ex.id}`);
      idLote = ex.id;
    } else if (ex) {
      if (ex.estado === "DESCARTADO") throw new HttpError(422, `El lote ${numero} está descartado.`);
      if (ex.fv !== vence) throw new HttpError(422, `El lote ${numero} ya existe con otro vencimiento (${ex.fv}).`);
      await tx.execute(sql`UPDATE lotes_medicamentos SET cantidad_actual=cantidad_actual+${cant}, cantidad_recibida=cantidad_recibida+${cant}, estado=CASE WHEN estado='AGOTADO' THEN 'ACTIVO' ELSE estado END,
        fecha_fabricacion=COALESCE(${fabricacion}::date, fecha_fabricacion), costo_unitario=COALESCE(${costo}::numeric, costo_unitario),
        observacion=CASE WHEN ${nota} = '' THEN observacion ELSE concat_ws(' | ', observacion, ${nota}::text) END, updated_at=now() WHERE id=${ex.id}`);
      idLote = ex.id;
    } else {
      idLote = rows(await tx.execute(sql`INSERT INTO lotes_medicamentos (id_producto,numero_lote,fecha_fabricacion,fecha_vencimiento,cantidad_recibida,cantidad_actual,costo_unitario,estado,observacion,fecha_ingreso,sucursal_id,created_at,updated_at)
        VALUES (${idProducto},${numero},${fabricacion},${vence},${cant},${cant},${costo ?? p.Precio_compra ?? 0},'ACTIVO',${"Regularización (stock sin lote)" + (nota ? " — " + nota : "")},now(),${suc},now(),now()) RETURNING id`))[0].id;
    }
    return { idLote, numero, cant, restante: sin - cant };
  });
  await registrarAuditoria({ idUsuario: u.id, modulo: "inventario_lotes", tabla: "lotes_medicamentos", registroId: res.idLote, accion: "REGULARIZAR_LOTE", despues: res, req });
  return { message: `Se movieron ${res.cant} unidades al lote ${res.numero}.` + (res.restante ? ` Quedan ${res.restante} sin lote.` : ""), id_lote: res.idLote, restante: res.restante };
}
export async function bajaSinLote(idProducto: number, b: Record<string, unknown>, req: Request, suc = 1) {
  const u = await requerir("inventario_lotes", "editar");
  const cant = n(b.cantidad); const motivo = String(b.motivo ?? "").trim();
  if (!/^\d+$/.test(String(b.cantidad ?? "")) || cant < 1) throw new HttpError(422, "La cantidad debe ser un entero mayor o igual a 1.");
  if (!motivo) throw new HttpError(422, "Indique el motivo de la baja (p. ej. conteo físico).");
  const r = await enTransaccion(async (tx) => {
    const [st] = rows(await tx.execute(sql`SELECT stock_total FROM stock WHERE id_producto=${idProducto} AND sucursal_id=${suc}`));
    const [{ en }] = rows(await tx.execute(sql`SELECT COALESCE(sum(cantidad_actual),0)::int AS en FROM lotes_medicamentos WHERE id_producto=${idProducto} AND sucursal_id=${suc} AND estado IN ('ACTIVO','VENCIDO') AND cantidad_actual>0`));
    const sin = n(st?.stock_total) - en;
    if (sin <= 0) throw new HttpError(422, "Este producto ya no tiene stock sin lote.");
    if (cant > sin) throw new HttpError(422, `Solo hay ${sin} unidades sin lote; no se pueden dar de baja ${cant}.`);
    const m = await ajusteTx(tx, idProducto, -cant, "Baja de stock sin lote: " + motivo, { idUsuario: u.id, sucursalId: suc, subtipo: "AJUSTE_SIN_LOTE", documentoReferencia: "BAJA-SIN-LOTE", observacion: motivo });
    return { sin, id: m.id_movimiento };
  });
  await registrarAuditoria({ idUsuario: u.id, modulo: "inventario_lotes", tabla: "movimientos_inventario", registroId: r.id, accion: "BAJA_SIN_LOTE", despues: { idProducto, cant, motivo }, req });
  return { message: `Se dieron de baja ${cant} unidades sin lote.` + (r.sin - cant > 0 ? ` Quedan ${r.sin - cant} sin lote.` : ""), restante: r.sin - cant, id_movimiento: r.id };
}
