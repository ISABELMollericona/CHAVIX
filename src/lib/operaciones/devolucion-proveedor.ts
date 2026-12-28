import { sql } from "drizzle-orm";
import { db } from "@/db";
import { registrarAuditoria } from "@/lib/audit";
import { HttpError, requerir } from "@/lib/inventario/acceso";
import { devolucionProveedorTx, devolucionTx, enTransaccion, ingresoTx } from "@/lib/inventario/stock";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;
const rows = (r: unknown) => (r as { rows: Row[] }).rows;
const MOD = "compras_registrodecompra";
export const MOTIVOS = ["VENCIDO", "POR_VENCER", "DANADO", "ERROR_ENVIO", "OTRO"];

export async function listar() {
  const u = await requerir(MOD, "ver");
  const data = rows(await db.execute(sql`
    SELECT d.id, d.motivo, d.estado, d.total::float AS total, d.observacion, d.resolucion, to_char(d.created_at - interval '4 hours', 'YYYY-MM-DD') AS fecha,
      pr.nombre_fiscal AS proveedor, pr.telefono,
      (SELECT json_agg(json_build_object('id', x.id, 'producto', p."Nombre_comercial", 'lote', x.numero_lote, 'cantidad', x.cantidad, 'costo', x.costo::float) ORDER BY x.id)
         FROM devolucion_proveedor_detalles x JOIN productos p ON p.id = x.id_producto WHERE x.id_devolucion = d.id) AS lineas
    FROM devoluciones_proveedor d LEFT JOIN proveedores pr ON pr.id = d.id_proveedor
    WHERE d.sucursal_id = ${u.sucursalId} ORDER BY d.id DESC LIMIT 100`));
  const proveedores = rows(await db.execute(sql`SELECT id, nombre_fiscal AS nombre FROM proveedores WHERE estado = 'ACTIVO' ORDER BY nombre_fiscal`));
  return { data, proveedores, puede_crear: u.can(MOD, "crear"), puede_resolver: u.can(MOD, "editar") };
}

/** Lotes con existencia que se pueden devolver; primero los vencidos o por vencer. */
export async function buscarLotes(q: string) {
  const u = await requerir(MOD, "ver");
  const s = `%${q.trim()}%`;
  return {
    lotes: rows(await db.execute(sql`
      SELECT l.id AS id_lote, l.id_producto, p."Nombre_comercial" AS producto, l.numero_lote, l.fecha_vencimiento::text AS vence, l.cantidad_actual AS disponible,
        COALESCE(l.costo_unitario, p."Precio_compra", 0)::float AS costo,
        COALESCE(l.id_proveedor, (SELECT c.id_proveedor FROM compras c WHERE c.id = l.id_compra)) AS id_proveedor
      FROM lotes_medicamentos l JOIN productos p ON p.id = l.id_producto
      WHERE l.sucursal_id = ${u.sucursalId} AND l.cantidad_actual > 0 AND l.estado IN ('ACTIVO','VENCIDO')
        AND (p."Nombre_comercial" ILIKE ${s} OR p.codigo ILIKE ${s} OR p."Cod_barrras" ILIKE ${s} OR l.numero_lote ILIKE ${s})
      ORDER BY l.fecha_vencimiento LIMIT 40`)),
  };
}

export async function crear(b: Record<string, unknown>, req: Request) {
  const u = await requerir(MOD, "crear");
  const idProveedor = Number(b.id_proveedor);
  const motivo = String(b.motivo ?? "");
  const lineas = Array.isArray(b.lineas) ? (b.lineas as Row[]) : [];
  if (!idProveedor) throw new HttpError(422, "Elija el proveedor.");
  if (!MOTIVOS.includes(motivo)) throw new HttpError(422, "Elija el motivo.");
  if (!lineas.length) throw new HttpError(422, "Agregue al menos un lote.");
  if (!rows(await db.execute(sql`SELECT 1 FROM proveedores WHERE id = ${idProveedor}`)).length) throw new HttpError(404, "Proveedor no encontrado.");
  const id = await enTransaccion(async (tx) => {
    const [d] = rows(await tx.execute(sql`INSERT INTO devoluciones_proveedor (id_proveedor, sucursal_id, id_usuario, motivo, observacion)
      VALUES (${idProveedor}, ${u.sucursalId}, ${u.id}, ${motivo}, ${String(b.observacion ?? "").trim().slice(0, 500) || null}) RETURNING id`));
    let total = 0;
    // Orden por producto: mismo orden de bloqueo que el resto de documentos de stock.
    const prods = rows(await tx.execute(sql`SELECT id, id_producto FROM lotes_medicamentos WHERE id IN (${sql.join(lineas.map((l) => sql`${Number(l.id_lote) || 0}`), sql`, `)})`));
    const prodDe = new Map(prods.map((x) => [Number(x.id), Number(x.id_producto)]));
    const clave = (l: Row) => prodDe.get(Number(l.id_lote)) ?? 0;
    for (const l of [...lineas].sort((a, c) => clave(a) - clave(c) || Number(a.id_lote) - Number(c.id_lote))) {
      const [lote] = rows(await tx.execute(sql`SELECT l.id_producto, l.numero_lote, COALESCE(l.costo_unitario, p."Precio_compra", 0)::float AS costo
        FROM lotes_medicamentos l JOIN productos p ON p.id = l.id_producto WHERE l.id = ${Number(l.id_lote)} AND l.sucursal_id = ${u.sucursalId}`));
      if (!lote) throw new HttpError(404, "Uno de los lotes ya no existe.");
      const m = await devolucionProveedorTx(tx, lote.id_producto, l.cantidad, Number(l.id_lote), { idUsuario: u.id, sucursalId: u.sucursalId, documentoReferencia: `DEVPROV-${d.id}`, observacion: `Devolución a proveedor ${d.id}`, permitirInactivo: true });
      total += m.cantidad * lote.costo;
      await tx.execute(sql`INSERT INTO devolucion_proveedor_detalles (id_devolucion, id_producto, id_lote, numero_lote, cantidad, costo)
        VALUES (${d.id}, ${lote.id_producto}, ${Number(l.id_lote)}, ${lote.numero_lote}, ${m.cantidad}, ${lote.costo})`);
    }
    await tx.execute(sql`UPDATE devoluciones_proveedor SET total = ${total.toFixed(2)} WHERE id = ${d.id}`);
    return d.id as number;
  });
  await registrarAuditoria({ idUsuario: u.id, modulo: MOD, tabla: "devoluciones_proveedor", registroId: id, accion: "DEVOLVER_PROVEEDOR", despues: b, req });
  return { id, message: `Devolución ${id} registrada. El stock ya salió.` };
}

/**
 * Cierra una devolución pendiente:
 * REPUESTO: el proveedor cambió la mercadería → ingresa el lote nuevo que indique.
 * NOTA_CREDITO: el proveedor la descuenta → solo se anota el número (no genera asiento contable).
 * RECHAZADA: no la aceptó → la mercadería vuelve a su lote.
 */
export async function resolver(b: Record<string, unknown>, req: Request) {
  const u = await requerir(MOD, "editar");
  const id = Number(b.id);
  const estado = String(b.estado ?? "");
  if (!["REPUESTO", "NOTA_CREDITO", "RECHAZADA"].includes(estado)) throw new HttpError(422, "Resolución no válida.");
  const nota = String(b.resolucion ?? "").trim().slice(0, 300);
  if (estado === "NOTA_CREDITO" && !nota) throw new HttpError(422, "Indique el número de la nota de crédito.");
  const nuevos = new Map((Array.isArray(b.lineas) ? (b.lineas as Row[]) : []).map((l) => [Number(l.id), l]));
  await enTransaccion(async (tx) => {
    const [d] = rows(await tx.execute(sql`SELECT estado FROM devoluciones_proveedor WHERE id = ${id} AND sucursal_id = ${u.sucursalId} FOR UPDATE`));
    if (!d) throw new HttpError(404, "Devolución no encontrada.");
    if (d.estado !== "PENDIENTE") throw new HttpError(409, "Esta devolución ya fue resuelta.");
    const det = rows(await tx.execute(sql`SELECT id, id_producto, id_lote, cantidad, costo::float AS costo FROM devolucion_proveedor_detalles WHERE id_devolucion = ${id} ORDER BY id_producto, id`));
    const o = { idUsuario: u.id, sucursalId: u.sucursalId, documentoReferencia: `DEVPROV-${id}`, permitirInactivo: true };
    for (const x of det) {
      if (estado === "RECHAZADA") await devolucionTx(tx, x.id_producto, x.cantidad, { ...o, idLote: x.id_lote, motivo: "devolucion_rechazada" });
      if (estado === "REPUESTO") {
        const l = nuevos.get(x.id);
        if (!l?.numero_lote || !l?.fecha_vencimiento) throw new HttpError(422, "Indique el lote y el vencimiento de cada producto repuesto.");
        await ingresoTx(tx, x.id_producto, x.cantidad, { ...o, motivo: "devolucion_proveedor", lote: { numero_lote: String(l.numero_lote), fecha_vencimiento: String(l.fecha_vencimiento), costo_unitario: x.costo } });
      }
    }
    await tx.execute(sql`UPDATE devoluciones_proveedor SET estado = ${estado}, resolucion = ${nota || null}, resuelto_at = now() WHERE id = ${id}`);
  });
  await registrarAuditoria({ idUsuario: u.id, modulo: MOD, tabla: "devoluciones_proveedor", registroId: id, accion: "RESOLVER_DEVOLUCION", despues: { estado, nota }, req });
  return { message: "Devolución resuelta." };
}
