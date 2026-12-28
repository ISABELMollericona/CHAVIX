import { and, eq, sql, inArray } from "drizzle-orm";
import { compras, detalleCompras, proveedores } from "@/db/schema";
import { enTransaccion } from "@/lib/inventario/stock";
import { ingresoTx, revertirIngresoCompraTx, StockException } from "@/lib/inventario/stock";
import type { Tx } from "@/db/tx";
import { contabilizarCompra } from "@/lib/finanzas/contabilidad-automatica";

export class CompraError extends Error { constructor(m: string, public status = 422, public contexto?: object) { super(m); } }

export type Articulo = { id: number; cantidad: number; precioUnit: number; precioVenta?: number; numero_lote: string; vencimiento: string };
export type DatosCompra = {
  id_proveedor?: number | null; nit_proveedor?: string; razon_social?: string; nro_factura?: string | null; fecha_factura?: string | null;
  codigo_autorizacion?: string | null; nro_dui_dim?: string; nro_doc_proveedor?: string | null; glosa?: string | null; codigo_control?: string;
  descuento?: number; gift_card?: number; tipo_cambio?: number; con_factura?: boolean; total: number; articulos: Articulo[];
};

const LARGOS: [keyof DatosCompra, number, string][] = [["nit_proveedor", 50, "NIT Proveedor"], ["razon_social", 200, "Razón Social"], ["nro_factura", 50, "Nro. de Factura"],
  ["codigo_autorizacion", 100, "Código de Autorización"], ["nro_dui_dim", 50, "Nro. DUI/DIM"], ["nro_doc_proveedor", 50, "Nro. Doc. Proveedor"], ["glosa", 500, "Glosa"], ["codigo_control", 50, "Código de Control"]];

// Date.parse acepta «2027-02-31» y la corre a marzo: se comprueba que el día exista.
const fechaReal = (v: string) => { const t = Date.parse(v.slice(0, 10)); return !isNaN(t) && new Date(t).toISOString().slice(0, 10) === v.slice(0, 10); };

export function validar(d: DatosCompra): string | null {
  if (!d.fecha_factura || isNaN(Date.parse(d.fecha_factura))) return "La fecha de factura es obligatoria.";
  for (const [k, max, n] of LARGOS) if (String(d[k] ?? "").length > max) return `${n}: máximo ${max} caracteres.`;
  if (Number(d.descuento ?? 0) < 0 || Number(d.gift_card ?? 0) < 0) return "El descuento y la gift card no pueden ser negativos.";
  if (!Array.isArray(d.articulos) || !d.articulos.length) return "Agrega al menos un artículo.";
  for (const [i, a] of d.articulos.entries()) {
    const n = `Línea ${i + 1}: `;
    if (!Number.isInteger(Number(a.id)) || !a.id) return n + "el producto es obligatorio.";
    if (!Number.isInteger(Number(a.cantidad)) || Number(a.cantidad) < 1) return n + "la cantidad debe ser un número entero mayor que 0.";
    if (isNaN(Number(a.precioUnit)) || Number(a.precioUnit) < 0) return n + "el precio unitario no puede ser negativo.";
    if (!String(a.numero_lote ?? "").trim()) return n + "falta el número de lote.";
    if (!a.vencimiento || !fechaReal(a.vencimiento)) return n + "falta la fecha de vencimiento del lote.";
  }
  return null;
}

const claveLote = (id: number, lote: string | null, venc: string | null) =>
  !lote?.trim() || !venc ? `${id}|SIN_LOTE` : `${id}|LOTE|${lote.trim()}|${String(venc).slice(0, 10)}`;
const f2 = (n: number) => n.toFixed(2);

async function resolverProveedor(tx: Tx, d: DatosCompra, crear: boolean) {
  let nit = d.nit_proveedor ?? ""; let razon = d.razon_social ?? ""; let id: number | null = d.id_proveedor ?? null; let creado = false;
  if (id) {
    const [p] = await tx.select().from(proveedores).where(eq(proveedores.id, id));
    // Solo se autocompleta lo que no se envió: un campo vaciado a propósito se respeta.
    if (p) { nit = d.nit_proveedor ?? p.numeroDocumento; razon = d.razon_social ?? p.nombreFiscal; }
  } else if (razon || nit) {
    if (crear) await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('candado_alta_proveedor'))`);
    let [p] = razon ? await tx.select().from(proveedores).where(eq(proveedores.nombreFiscal, razon)).limit(1) : [];
    if (!p && nit) [p] = await tx.select().from(proveedores).where(eq(proveedores.numeroDocumento, nit)).limit(1);
    if (p) { id = p.id; nit = d.nit_proveedor ?? p.numeroDocumento; razon = d.razon_social ?? p.nombreFiscal; }
    else if (razon) {
      const [n] = await tx.insert(proveedores).values({ tipoDocumento: "NIT", numeroDocumento: nit || "0", nombreFiscal: razon, estado: "ACTIVO" }).returning({ id: proveedores.id });
      id = n.id; creado = true;
    }
  }
  return { id, nit, razon, creado };
}

function cabecera(d: DatosCompra, prov: { id: number | null; nit: string; razon: string }) {
  const importe = d.articulos.reduce((s, a) => s + Number(a.cantidad) * Number(a.precioUnit), 0);
  const desc = Number(d.descuento ?? 0), gift = Number(d.gift_card ?? 0);
  const pagar = Math.max(0, importe - desc - gift);
  return {
    idProveedor: prov.id, nitProveedor: prov.nit, razonSocial: prov.razon, nroFactura: d.nro_factura ?? null, fechaFactura: d.fecha_factura || null,
    codigoAutorizacion: d.codigo_autorizacion ?? null, nroDuiDim: d.nro_dui_dim ?? "0", nroDocProveedor: d.nro_doc_proveedor ?? null, glosa: d.glosa ?? null,
    codigoControl: d.codigo_control ?? "0", importeTotal: f2(importe), descuento: f2(desc), giftCard: f2(gift), totalPagar: f2(pagar), totalPagado: f2(pagar),
    totalSaldo: "0", subTotal: f2(importe), updatedAt: new Date(),
    tipoCambio: f2(Number(d.tipo_cambio) > 0 ? Number(d.tipo_cambio) : 6.96), conFactura: !!d.con_factura,
  };
}

export async function crearCompra(d: DatosCompra, u: { id: number; nombre: string }, sucursalId = 1) {
  const err = validar(d); if (err) throw new CompraError(err);
  const r = await enTransaccion(async (tx) => {
    // Doble envío: las compras del mismo usuario se registran de a una (el candado vale en todas las instancias).
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${"compra:" + u.id}))`);
    const prov = await resolverProveedor(tx, d, true);
    const cab = cabecera(d, prov);
    if (await esDobleEnvio(tx, d, cab, u.id, sucursalId))
      throw new CompraError("Esta compra ya se registró hace unos segundos. Revise el listado antes de volver a guardarla.", 409);
    await exigirFacturaNueva(tx, cab);
    const [c] = await tx.insert(compras).values({ ...cab, estado: "ACTIVO", estadoEnvio: "Pendiente", idUsuario: u.id, sucursalId, responsableCompra: u.nombre }).returning();
    const det: { id: number }[] = [];
    for (const a of d.articulos) {
      const [r] = await tx.insert(detalleCompras).values({
        idCompra: c.id, idProducto: a.id, cantidad: a.cantidad, precioUnitario: f2(a.precioUnit), precioTotal: f2(a.cantidad * a.precioUnit),
        precioVenta: f2(a.precioVenta ?? 0), numeroLote: a.numero_lote.trim(), fechaVencimiento: a.vencimiento.slice(0, 10),
      }).returning({ id: detalleCompras.id });
      det.push(r);
    }
    const orden = d.articulos.map((_, i) => i).sort((x, y) => d.articulos[x].id - d.articulos[y].id || x - y);
    const movimientos: Record<number, number> = {};
    for (const i of orden) {
      const a = d.articulos[i];
      try {
        const res = await ingresoTx(tx, a.id, a.cantidad, {
          idUsuario: u.id, sucursalId, motivo: "Compra a proveedor", subtipo: "COMPRA", idCompra: c.id,
          documentoReferencia: `COMPRA#${c.id}-FACT#${d.nro_factura ?? ""}`, observacion: `Compra registrada por ${u.nombre} - Proveedor: ${prov.razon}`,
          costoUnitario: a.precioUnit, lote: { numero_lote: a.numero_lote.trim(), fecha_vencimiento: a.vencimiento.slice(0, 10), costo_unitario: a.precioUnit },
        });
        await tx.update(detalleCompras).set({ idLote: res.porciones[0]?.id_lote ?? null }).where(eq(detalleCompras.id, det[i].id));
        movimientos[i] = res.id_movimiento;
      } catch (e) { if (e instanceof StockException) throw new StockException(`Línea ${i + 1}: ${e.message}`, e.status, e.contexto); throw e; }
    }
    return { compra: c, proveedorId: prov.id, proveedorCreado: prov.creado, movimientos: Object.keys(movimientos).map(Number).sort((a, b) => a - b).map((k) => movimientos[k]) };
  });
  // Fuera de la transacción: un fallo contable no debe deshacer la compra.
  await contabilizarCompra({ compraId: r.compra.id, total: Number(r.compra.totalPagar), proveedor: r.compra.razonSocial, idUsuario: u.id, sucursalId });
  return r;
}

// Misma regla que ORBIX: la factura de un proveedor entra una sola vez. «0» y «s/n» no identifican nada,
// y dos códigos de autorización distintos son facturas distintas.
async function exigirFacturaNueva(tx: Tx, cab: ReturnType<typeof cabecera>, exceptoId = 0) {
  const numero = String(cab.nroFactura ?? "").trim().toLowerCase();
  if (["", "0", "-", "s/n", "sn"].includes(numero)) return;
  await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${"factura:" + numero}))`);
  const nit = cab.nitProveedor && cab.nitProveedor !== "0" ? cab.nitProveedor : null;
  const auto = cab.codigoAutorizacion || null;
  const [previa] = (await tx.execute(sql`SELECT id FROM compras WHERE id <> ${exceptoId} AND estado = 'ACTIVO' AND lower(trim(nro_factura)) = ${numero}
    AND (id_proveedor = ${cab.idProveedor} OR lower(razon_social) = lower(NULLIF(${cab.razonSocial ?? ""}, '')) OR nit_proveedor = ${nit})
    AND (${auto}::text IS NULL OR COALESCE(codigo_autorizacion, '') IN ('', ${auto}::text)) LIMIT 1`)).rows as { id: number }[];
  if (previa) throw new CompraError(`La factura N° ${cab.nroFactura} de ese proveedor ya está registrada (compra #${previa.id}).`, 409);
}

const huellaLinea = (id: number, cant: number, precio: number, lote: string, venc: string) => [id, cant, f2(precio), lote.trim(), venc.slice(0, 10)].join("|");

/** Misma cabecera y mismas líneas que una compra activa creada por este usuario en los últimos 15 segundos. */
async function esDobleEnvio(tx: Tx, d: DatosCompra, cab: ReturnType<typeof cabecera>, idUsuario: number, sucursalId: number) {
  const previas = (await tx.execute(sql`SELECT id FROM compras WHERE id_usuario = ${idUsuario} AND sucursal_id = ${sucursalId} AND estado = 'ACTIVO'
    AND created_at > now() - interval '15 seconds' AND total_pagar = ${cab.totalPagar}
    AND COALESCE(nro_factura, '') = ${cab.nroFactura ?? ""} AND COALESCE(razon_social, '') = ${cab.razonSocial ?? ""}`)).rows as { id: number }[];
  const pedido = d.articulos.map((a) => huellaLinea(Number(a.id), Number(a.cantidad), Number(a.precioUnit), a.numero_lote, a.vencimiento)).sort().join(";");
  for (const p of previas) {
    const det = await tx.select().from(detalleCompras).where(and(eq(detalleCompras.idCompra, p.id), eq(detalleCompras.activo, true)));
    const hecho = det.map((x) => huellaLinea(x.idProducto!, x.cantidad, Number(x.precioUnitario), x.numeroLote ?? "", String(x.fechaVencimiento ?? ""))).sort().join(";");
    if (hecho === pedido) return true;
  }
  return false;
}

function reglasEdicion(c: { estado: string; estadoEnvio: string; createdAt: Date | null }, verbo: string) {
  if (c.estado !== "ACTIVO") throw new CompraError(verbo === "editar" ? "No se puede editar una compra anulada." : "La compra ya está anulada.");
  if (c.estadoEnvio.trim().toLowerCase() !== "pendiente") throw new CompraError(`No se puede ${verbo === "editar" ? "editar" : "anular localmente"} una compra cuyo estado de envío al SIAT ya cambió.`);
  if (c.createdAt && Date.now() - c.createdAt.getTime() > 24 * 3600 * 1000)
    throw new CompraError(verbo === "editar" ? "No se puede editar: han pasado más de 24 horas desde que se creó la compra." : "Solo se pueden anular compras dentro de las primeras 24 horas.", 403);
}

function errorStock(e: StockException, nombre: string, lote: string, requerida: number, accion: string) {
  const disp = e.contexto.disponible ?? e.contexto.stock_total;
  const msg = disp !== undefined
    ? `No se puede ${accion} la compra: el producto «${nombre}» (lote ${lote}) tiene ${disp} unidades disponibles, pero se deben revertir ${requerida}. Faltan ${Math.max(0, requerida - Number(disp))} unidades; pudieron venderse, consumirse o ajustarse. No se aplicó ningún cambio.`
    : `No se puede ${accion} la compra porque falló la reversión del producto «${nombre}» (lote ${lote}): ${e.message} No se aplicó ningún cambio.`;
  return new StockException(msg, e.status, { ...e.contexto, producto: nombre, lote, cantidad_compra: requerida });
}

export async function actualizarCompra(id: number, d: DatosCompra, u: { id: number; nombre: string }) {
  let sucursalId = 1;
  const err = validar(d); if (err) throw new CompraError(err);
  const r = await enTransaccion(async (tx) => {
    const [c] = (await tx.execute(sql`SELECT id, estado, estado_envio AS "estadoEnvio", created_at AS "createdAt", sucursal_id AS "sucursalId" FROM compras WHERE id = ${id} FOR UPDATE`)).rows as never[];
    if (!c) throw new CompraError("Compra no encontrada.", 404);
    sucursalId = (c as { sucursalId: number | null }).sucursalId ?? 1;
    const cc = c as { estado: string; estadoEnvio: string; createdAt: Date | string };
    reglasEdicion({ ...cc, createdAt: cc.createdAt ? new Date(cc.createdAt) : null }, "editar");
    const prov = await resolverProveedor(tx, d, true);
    await exigirFacturaNueva(tx, cabecera(d, prov), id);
    const antes = await tx.select({ d: detalleCompras, nombre: sql<string>`(SELECT COALESCE(p."Nombre_comercial", p."Nombre_generico") FROM productos p WHERE p.id = ${detalleCompras.idProducto})` })
      .from(detalleCompras).where(and(eq(detalleCompras.idCompra, id), eq(detalleCompras.activo, true)));
    const viejas = new Map<string, { cant: number; idProducto: number; idLote: number | null; nombre: string; lote: string }>();
    for (const { d: x, nombre } of antes) {
      const k = x.idLote ? claveLote(x.idProducto!, x.numeroLote, x.fechaVencimiento) : claveLote(x.idProducto!, null, null);
      const v = viejas.get(k) ?? { cant: 0, idProducto: x.idProducto!, idLote: x.idLote, nombre: nombre ?? `Producto #${x.idProducto}`, lote: x.numeroLote ?? "SIN LOTE" };
      v.cant += x.cantidad; viejas.set(k, v);
    }
    const nuevas = new Map<string, { cant: number; art: Articulo }>();
    for (const a of d.articulos) { const k = claveLote(a.id, a.numero_lote, a.vencimiento); const v = nuevas.get(k) ?? { cant: 0, art: a }; v.cant += a.cantidad; nuevas.set(k, v); }
    const lotes = new Map<string, number | null>();
    const claves = [...new Set([...viejas.keys(), ...nuevas.keys()])].sort((a, b) => Number(a.split("|")[0]) - Number(b.split("|")[0]) || (a < b ? -1 : 1));
    for (const k of claves) {
      const v = viejas.get(k), n = nuevas.get(k);
      if (v) lotes.set(k, v.idLote);
      const delta = (n?.cant ?? 0) - (v?.cant ?? 0);
      if (delta === 0) continue;
      if (delta < 0) {
        try { await revertirIngresoCompraTx(tx, v!.idProducto, -delta, v!.idLote, { idUsuario: u.id, sucursalId, motivo: "Reversión por edición de compra", subtipo: "EDICION_COMPRA", documentoReferencia: `COMPRA#${id}`, observacion: `Ajuste de existencias por edición de compra #${id}.` }); }
        catch (e) { if (e instanceof StockException) throw errorStock(e, v!.nombre, v!.lote, -delta, "editar"); throw e; }
      } else {
        const a = n!.art;
        try {
          const r = await ingresoTx(tx, a.id, delta, { idUsuario: u.id, sucursalId, motivo: "Compra a proveedor (edición)", subtipo: "EDICION_COMPRA", idCompra: id, documentoReferencia: `COMPRA#${id}`,
            observacion: `Compra editada por ${u.nombre} - Proveedor: ${prov.razon}`, costoUnitario: a.precioUnit, lote: { numero_lote: a.numero_lote.trim(), fecha_vencimiento: a.vencimiento.slice(0, 10), costo_unitario: a.precioUnit } });
          lotes.set(k, r.porciones[0]?.id_lote ?? null);
        } catch (e) { if (e instanceof StockException) throw errorStock(e, `Producto #${a.id}`, a.numero_lote, delta, "editar"); throw e; }
      }
    }
    await tx.update(detalleCompras).set({ activo: false, updatedAt: new Date() }).where(and(eq(detalleCompras.idCompra, id), eq(detalleCompras.activo, true)));
    const [nueva] = await tx.update(compras).set(cabecera(d, prov)).where(eq(compras.id, id)).returning();
    for (const a of d.articulos) {
      await tx.insert(detalleCompras).values({ idCompra: id, idProducto: a.id, idLote: lotes.get(claveLote(a.id, a.numero_lote, a.vencimiento)) ?? null, numeroLote: a.numero_lote.trim(),
        fechaVencimiento: a.vencimiento.slice(0, 10), cantidad: a.cantidad, precioUnitario: f2(a.precioUnit), precioTotal: f2(a.cantidad * a.precioUnit), precioVenta: f2(a.precioVenta ?? 0) });
    }
    await tx.execute(sql`UPDATE libro_diario SET estado = 'ANULADO', updated_at = now() WHERE documento_referencia = ${"COMP-" + id} AND estado <> 'ANULADO'`).catch(() => {});
    return { antes: cc, despues: nueva };
  });
  await contabilizarCompra({ compraId: id, total: Number(r.despues.totalPagar), proveedor: r.despues.razonSocial, idUsuario: u.id, sucursalId });
  return r;
}

export async function anularCompra(id: number, u: { id: number }) {
  return enTransaccion(async (tx) => {
    const [c] = (await tx.execute(sql`SELECT id, estado, estado_envio AS "estadoEnvio", created_at AS "createdAt", sucursal_id AS "sucursalId" FROM compras WHERE id = ${id} FOR UPDATE`)).rows as never[];
    if (!c) throw new CompraError("Compra no encontrada.", 404);
    const sucursalId = (c as { sucursalId: number | null }).sucursalId ?? 1;
    const cc = c as { estado: string; estadoEnvio: string; createdAt: Date | string };
    reglasEdicion({ ...cc, createdAt: cc.createdAt ? new Date(cc.createdAt) : null }, "anular");
    const det = await tx.select({ d: detalleCompras, nombre: sql<string>`(SELECT COALESCE(p."Nombre_comercial", p."Nombre_generico") FROM productos p WHERE p.id = ${detalleCompras.idProducto})` })
      .from(detalleCompras).where(and(eq(detalleCompras.idCompra, id), eq(detalleCompras.activo, true)));
    det.sort((a, b) => (a.d.idProducto! - b.d.idProducto!) || ((a.d.idLote ?? 0) - (b.d.idLote ?? 0)) || a.d.id - b.d.id);
    for (const { d, nombre } of det) {
      try { await revertirIngresoCompraTx(tx, d.idProducto!, d.cantidad, d.idLote, { idUsuario: u.id, sucursalId, motivo: "Anulación de compra", subtipo: "ANULACION_COMPRA", documentoReferencia: `COMPRA#${id}`, observacion: `Anulación de compra #${id}, confirmada por código de correo.` }); }
      catch (e) { if (e instanceof StockException) throw errorStock(e, nombre ?? `Producto #${d.idProducto}`, d.numeroLote ?? "SIN LOTE", d.cantidad, "anular"); throw e; }
    }
    await tx.update(compras).set({ estado: "ANULADO", updatedAt: new Date() }).where(eq(compras.id, id));
    await tx.execute(sql`UPDATE libro_diario SET estado = 'ANULADO', updated_at = now() WHERE documento_referencia = ${"COMP-" + id} AND estado <> 'ANULADO'`).catch(() => {});
    return cc;
  });
}
void inArray;
