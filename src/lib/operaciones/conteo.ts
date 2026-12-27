import { sql } from "drizzle-orm";
import { db } from "@/db";
import { registrarAuditoria } from "@/lib/audit";
import { HttpError, requerir } from "@/lib/inventario/acceso";
import { ajusteTx, devolucionTx, enTransaccion, StockException } from "@/lib/inventario/stock";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;
const rows = (r: unknown) => (r as { rows: Row[] }).rows;
const MOD = "inventario_lotes";

async function abierto(id: number, suc: number) {
  const [c] = rows(await db.execute(sql`SELECT * FROM conteos_inventario WHERE id = ${id} AND sucursal_id = ${suc}`));
  if (!c) throw new HttpError(404, "Conteo no encontrado.");
  if (c.estado !== "ABIERTO") throw new HttpError(409, "Este conteo ya está cerrado.");
  return c;
}

export async function listarConteos() {
  const u = await requerir(MOD, "ver");
  const data = rows(await db.execute(sql`
    SELECT c.id, c.estado, c.observacion, to_char(c.created_at - interval '4 hours', 'YYYY-MM-DD HH24:MI') AS fecha,
      concat_ws(' ', us.nombre, us.apellidos) AS usuario,
      (SELECT count(*)::int FROM conteo_detalles d WHERE d.id_conteo = c.id) AS lineas,
      (SELECT count(*)::int FROM conteo_detalles d WHERE d.id_conteo = c.id AND d.contado <> d.sistema) AS diferencias
    FROM conteos_inventario c LEFT JOIN usuarios us ON us.id = c.id_usuario
    WHERE c.sucursal_id = ${u.sucursalId} ORDER BY c.id DESC LIMIT 50`));
  return { data, puede_editar: u.can(MOD, "editar") };
}

export async function crearConteo(observacion: string, req: Request) {
  const u = await requerir(MOD, "editar");
  const [c] = rows(await db.execute(sql`INSERT INTO conteos_inventario (sucursal_id, id_usuario, observacion) VALUES (${u.sucursalId}, ${u.id}, ${observacion.trim().slice(0, 300) || null}) RETURNING id`));
  await registrarAuditoria({ idUsuario: u.id, modulo: MOD, tabla: "conteos_inventario", registroId: c.id, accion: "CREAR_CONTEO", req });
  return { id: c.id as number };
}

export async function detalleConteo(id: number) {
  const u = await requerir(MOD, "ver");
  const [c] = rows(await db.execute(sql`SELECT * FROM conteos_inventario WHERE id = ${id} AND sucursal_id = ${u.sucursalId}`));
  if (!c) throw new HttpError(404, "Conteo no encontrado.");
  const lineas = rows(await db.execute(sql`
    SELECT d.id, d.id_producto, d.id_lote, d.sistema, d.contado, d.contado - d.sistema AS diferencia, p.codigo, p."Nombre_comercial" AS producto,
      COALESCE(l.numero_lote, 'SIN LOTE') AS lote, l.fecha_vencimiento::text AS vence,
      ((d.contado - d.sistema) * COALESCE(l.costo_unitario, p."Precio_compra", 0))::float AS valor
    FROM conteo_detalles d JOIN productos p ON p.id = d.id_producto LEFT JOIN lotes_medicamentos l ON l.id = d.id_lote
    WHERE d.id_conteo = ${id} ORDER BY d.updated_at DESC`));
  return { conteo: c, lineas };
}

/** Busca por código de barras, código o nombre; devuelve cada producto con sus lotes y lo que dice el sistema. */
export async function buscarParaContar(q: string) {
  const u = await requerir(MOD, "ver");
  const t = q.trim();
  if (!t) return { productos: [] };
  let ps = rows(await db.execute(sql`SELECT id, codigo, "Nombre_comercial" AS nombre, "Cod_barrras" AS barras FROM productos WHERE "Cod_barrras" = ${t} OR codigo = ${t} LIMIT 5`));
  if (!ps.length) ps = rows(await db.execute(sql`SELECT id, codigo, "Nombre_comercial" AS nombre, "Cod_barrras" AS barras FROM productos
    WHERE "Nombre_comercial" ILIKE ${"%" + t + "%"} OR "Nombre_generico" ILIKE ${"%" + t + "%"} ORDER BY "Nombre_comercial" LIMIT 10`));
  const productos = [];
  for (const p of ps) {
    const lotes = rows(await db.execute(sql`SELECT id, numero_lote, fecha_vencimiento::text AS vence, cantidad_actual AS sistema FROM lotes_medicamentos
      WHERE id_producto = ${p.id} AND sucursal_id = ${u.sucursalId} AND estado IN ('ACTIVO','VENCIDO','AGOTADO') ORDER BY (cantidad_actual > 0) DESC, fecha_vencimiento LIMIT 30`));
    const [s] = rows(await db.execute(sql`SELECT
      COALESCE((SELECT stock_total FROM stock WHERE id_producto = ${p.id} AND sucursal_id = ${u.sucursalId} LIMIT 1), 0)::int
      - COALESCE((SELECT sum(cantidad_actual) FROM lotes_medicamentos WHERE id_producto = ${p.id} AND sucursal_id = ${u.sucursalId} AND estado IN ('ACTIVO','VENCIDO') AND cantidad_actual > 0), 0)::int AS sin_lote`));
    if (s.sin_lote > 0) lotes.push({ id: null, numero_lote: "SIN LOTE", vence: null, sistema: s.sin_lote });
    productos.push({ ...p, lotes });
  }
  return { productos };
}

export async function guardarLinea(id: number, b: Record<string, unknown>) {
  const u = await requerir(MOD, "editar");
  await abierto(id, u.sucursalId);
  const idProducto = Number(b.id_producto);
  const idLote = b.id_lote ? Number(b.id_lote) : null;
  const contado = Number(b.contado);
  if (!idProducto) throw new HttpError(422, "Falta el producto.");
  if (b.contado === "" || !Number.isInteger(contado) || contado < 0 || contado > 1_000_000) throw new HttpError(422, "La cantidad contada debe ser un número entero, 0 o mayor.");
  let sistema: number;
  if (idLote) {
    const [l] = rows(await db.execute(sql`SELECT cantidad_actual FROM lotes_medicamentos WHERE id = ${idLote} AND id_producto = ${idProducto} AND sucursal_id = ${u.sucursalId}`));
    if (!l) throw new HttpError(404, "El lote no pertenece a este producto.");
    sistema = Number(l.cantidad_actual);
  } else {
    const { productos } = await buscarSinLote(idProducto, u.sucursalId);
    sistema = productos;
    if (contado > sistema) throw new HttpError(422, "No se puede sumar stock sin lote. Registre el sobrante como Ingreso, con su número de lote y vencimiento.");
  }
  await db.execute(sql`INSERT INTO conteo_detalles (id_conteo, id_producto, id_lote, sistema, contado) VALUES (${id}, ${idProducto}, ${idLote}, ${sistema}, ${contado})
    ON CONFLICT (id_conteo, id_producto, (COALESCE(id_lote, 0))) DO UPDATE SET sistema = ${sistema}, contado = ${contado}, updated_at = now()`);
  return { sistema, contado, diferencia: contado - sistema };
}

async function buscarSinLote(idProducto: number, suc: number) {
  const [s] = rows(await db.execute(sql`SELECT
    COALESCE((SELECT stock_total FROM stock WHERE id_producto = ${idProducto} AND sucursal_id = ${suc} LIMIT 1), 0)::int
    - COALESCE((SELECT sum(cantidad_actual) FROM lotes_medicamentos WHERE id_producto = ${idProducto} AND sucursal_id = ${suc} AND estado IN ('ACTIVO','VENCIDO') AND cantidad_actual > 0), 0)::int AS n`));
  return { productos: Math.max(0, Number(s.n)) };
}

export async function quitarLinea(id: number, idLinea: number) {
  const u = await requerir(MOD, "editar");
  await abierto(id, u.sucursalId);
  await db.execute(sql`DELETE FROM conteo_detalles WHERE id = ${idLinea} AND id_conteo = ${id}`);
  return {};
}

export async function anularConteo(id: number, req: Request) {
  const u = await requerir(MOD, "editar");
  await abierto(id, u.sucursalId);
  await db.execute(sql`UPDATE conteos_inventario SET estado = 'ANULADO', cerrado_at = now(), id_usuario_cierre = ${u.id} WHERE id = ${id}`);
  await registrarAuditoria({ idUsuario: u.id, modulo: MOD, tabla: "conteos_inventario", registroId: id, accion: "ANULAR_CONTEO", req });
  return { message: "Conteo anulado. No se cambió el stock." };
}

/**
 * Ajusta el stock por la DIFERENCIA de cada línea (contado − sistema al momento de contar), así las ventas
 * hechas después de contar no se deshacen. Todo en una transacción.
 */
export async function aplicarConteo(id: number, req: Request) {
  const u = await requerir(MOD, "editar");
  await abierto(id, u.sucursalId);
  const ajustes = await enTransaccion(async (tx) => {
    const [c] = rows(await tx.execute(sql`SELECT estado FROM conteos_inventario WHERE id = ${id} FOR UPDATE`));
    if (c.estado !== "ABIERTO") throw new HttpError(409, "Este conteo ya está cerrado.");
    const lineas = rows(await tx.execute(sql`SELECT d.id_producto, d.id_lote, d.contado - d.sistema AS delta, p."Nombre_comercial" AS nombre
      FROM conteo_detalles d JOIN productos p ON p.id = d.id_producto WHERE d.id_conteo = ${id} AND d.contado <> d.sistema ORDER BY d.id_producto, d.id`));
    for (const l of lineas) {
      const delta = Number(l.delta);
      const o = { idUsuario: u.id, sucursalId: u.sucursalId, idLote: l.id_lote as number | null, documentoReferencia: `CONTEO-${id}`, observacion: `Conteo físico ${id}`, subtipo: "AJUSTE" };
      try {
        if (delta > 0) await devolucionTx(tx, l.id_producto, delta, { ...o, motivo: "Conteo físico" });
        else await ajusteTx(tx, l.id_producto, delta, "Conteo físico", o);
      } catch (e) {
        if (e instanceof StockException) throw new StockException(`${l.nombre}: ${e.message} Vuelva a contar ese producto.`, e.status, e.contexto);
        throw e;
      }
    }
    await tx.execute(sql`UPDATE conteos_inventario SET estado = 'APLICADO', cerrado_at = now(), id_usuario_cierre = ${u.id} WHERE id = ${id}`);
    return lineas.length;
  });
  await registrarAuditoria({ idUsuario: u.id, modulo: MOD, tabla: "conteos_inventario", registroId: id, accion: "APLICAR_CONTEO", despues: { ajustes }, req });
  return { message: `Conteo aplicado: ${ajustes} ajuste(s) de stock.` };
}
