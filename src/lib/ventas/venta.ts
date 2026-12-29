import { sql, eq, and, or, inArray } from "drizzle-orm";
import { db } from "@/db";
import { dbTx } from "@/db/tx";
import { clientes, facturas, detalleFactura, cajaSesiones, productos, ventasTransacciones } from "@/db/schema";
import { salidaTx } from "@/lib/inventario/stock";
import { auditar } from "@/lib/nucleo/auditar";
import { contabilizarVenta } from "@/lib/finanzas/contabilidad-automatica";
import { VentaError, n, r2, sucursalActual, configValor } from "./comun";
import { emitirFacturaSiat, type ResultadoEmisionSiat } from "./integracion-siat";

export type LineaVenta = {
  id: number; cantidad: number; precio: number; id_lote?: number | null; numero_lote?: string | null; fecha_vencimiento?: string | null;
  descuento_tipo?: string; descuento_valor?: number; es_bonificacion?: boolean;
};
export type EntradaVenta = {
  transaction_id: string; total: number; productos: LineaVenta[]; id_cliente?: number; complemento?: string; nombre_cliente?: string; correo_cliente?: string;
  es_nota_venta?: boolean; descuento_tipo?: string; descuento_valor?: number;
  monto_efectivo?: number; monto_qr?: number; monto_tarjeta?: number; monto_transferencia?: number; monto_deposito?: number;
  numero_tarjeta?: string; monto_total_usd?: number; tipo_cambio?: number; fecha_vencimiento?: string | null;
  codigo_excepcion?: number | null; codigo_punto_venta?: number | null;
  /** Momento real de una nota de venta hecha sin internet (máx. 7 días atrás). */
  fecha_venta_offline?: string | null;
};

/** Port de FacturasController::validarPreciosYDescuentosServidor. */
async function validarPrecios(e: EntradaVenta, puedeDescuentoEspecial: boolean) {
  const ids = [...new Set(e.productos.map((p) => n(p.id)))].filter((x) => x > 0);
  const filas = ids.length ? await db.select({ id: productos.id, precio: productos.precioVenta }).from(productos).where(inArray(productos.id, ids)) : [];
  const oficiales = new Map(filas.map((f) => [f.id, n(f.precio)]));
  const errores: object[] = [];
  let bruto = 0, descItems = 0, brutoSB = 0, descSB = 0;
  e.productos.forEach((p, i) => {
    const id = n(p.id), cant = Math.trunc(n(p.cantidad)), precio = p.precio == null ? -1 : n(p.precio, -1);
    if (id <= 0 || !oficiales.has(id)) { errores.push({ linea: i + 1, motivo: "Producto inexistente", producto_id: id }); return; }
    if (cant < 1) { errores.push({ linea: i + 1, motivo: "Cantidad invalida", producto_id: id }); return; }
    const of = oficiales.get(id)!;
    if (precio < 0 || Math.abs(precio - of) > 0.01) { errores.push({ linea: i + 1, motivo: "El precio no coincide con el precio vigente del producto", producto_id: id, precio_enviado: precio, precio_vigente: of }); return; }
    const tipo = p.descuento_tipo ?? "BS", valor = n(p.descuento_valor), br = of * cant;
    if (!["BS", "%"].includes(tipo) || valor < 0 || (tipo === "%" && valor > 100) || (tipo === "BS" && valor > br + 0.005)) { errores.push({ linea: i + 1, motivo: "Descuento invalido", producto_id: id }); return; }
    const d = tipo === "%" ? (br * valor) / 100 : valor;
    bruto += br; descItems += d;
    if (!p.es_bonificacion) { brutoSB += br; descSB += d; }
  });
  if (errores.length) throw new VentaError("La venta contiene datos que no coinciden con los precios o descuentos vigentes. Actualice el carrito e intente de nuevo.", 422, "INVALID_PRICING", { errores });
  const subtotal = Math.max(0, bruto - descItems);
  const tipoG = e.descuento_tipo ?? "BS", valorG = n(e.descuento_valor);
  if (valorG < 0 || !["BS", "%"].includes(tipoG) || (tipoG === "%" && valorG > 100)) throw new VentaError("Descuento global invalido.", 422, "INVALID_PRICING");
  const descG = tipoG === "%" ? r2((subtotal * valorG) / 100) : valorG;
  if (descG > subtotal + 0.005) throw new VentaError("El descuento global supera el importe de la venta.", 422, "INVALID_PRICING");
  const tope = n(await configValor(dbTx() as never, "descuento_maximo_porcentaje", "0"));
  if (tope > 0 && brutoSB > 0) {
    const pct = ((descSB + descG) / brutoSB) * 100;
    if (pct > tope + 0.005 && !puedeDescuentoEspecial)
      throw new VentaError(`El descuento (${r2(pct)}%) supera el maximo permitido (${tope}%) y requiere autorizacion especial.`, 403, "DISCOUNT_NOT_AUTHORIZED");
  }
  const totalServidor = Math.max(0, r2(subtotal - descG));
  if (Math.abs(totalServidor - n(e.total)) > 0.5) throw new VentaError("El total de la venta no coincide con el calculado. Actualice el carrito e intente de nuevo.", 422, "TOTAL_MISMATCH");
}

/** 7+ combinaciones declaradas al SIAT (misma tabla del original). */
export function formaPagoDe(m: { ef: number; qr: number; ta: number; tr: number; de: number }) {
  const E = m.ef > 0, Q = m.qr > 0, T = m.ta > 0, R = m.tr > 0, D = m.de > 0;
  if (E && T && !Q && !R && !D) return "EFECTIVO_TARJETA";
  if (E && Q && !T && !R && !D) return "EFECTIVO_QR";
  if (E && R && !T && !Q && !D) return "EFECTIVO_TRANSFERENCIA";
  if (R && D && !E && !T && !Q) return "TRANSFERENCIA_DEPOSITO";
  if (R && Q && !E && !T && !D) return "TRANSFERENCIA_BILLETERA";
  if (T && R && D && !E && !Q) return "TARJETA_TRANSFERENCIA_DEPOSITO";
  if (T && Q && !E && !R && !D) return "TARJETA_QR";
  if (T && !E && !Q && !R && !D) return "TARJETA";
  if (Q && !E && !T && !R && !D) return "QR";
  if (R && !E && !T && !Q && !D) return "TRANSFERENCIA";
  if (D && !E && !T && !Q && !R) return "DEPOSITO";
  if (E && D && !T && !Q && !R) return "EFECTIVO_DEPOSITO";
  return "EFECTIVO";
}

export type ResultadoVenta = { factura_id: number; numero_factura: string | null; tipo_documento: "nota_venta" | "factura"; total: number; siat?: ResultadoEmisionSiat };

/** Una reserva "en_proceso" más vieja que esto es de una función que murió (maxDuration de /api/ventas/emitir: 90 s). */
const RESERVA_ABANDONADA_SEG = 150;
/** Solo su mismo usuario puede reclamar una reserva abandonada: la venta se registra en su caja. */
const abandonada = (idUsuario: number) => sql<boolean>`(${ventasTransacciones.estado} = 'en_proceso' AND ${ventasTransacciones.idUsuario} = ${idUsuario} AND ${ventasTransacciones.createdAt} < now()::timestamp - make_interval(secs => ${RESERVA_ABANDONADA_SEG}))`;

async function leerReserva(transactionId: string, idUsuario: number) {
  const [r] = await db.select({
    estado: ventasTransacciones.estado, idUsuario: ventasTransacciones.idUsuario, idFactura: ventasTransacciones.idFactura, abandonada: abandonada(idUsuario),
  }).from(ventasTransacciones).where(eq(ventasTransacciones.transactionId, transactionId));
  return r;
}

/** 409 de transacción repetida. Los datos de la venta solo se devuelven a quien la registró. */
async function errorDuplicada(transactionId: string, idUsuario: number) {
  const r = await leerReserva(transactionId, idUsuario);
  if (r?.estado !== "procesada") return new VentaError("Esta transacción se está procesando. Espere un momento y vuelva a intentar.", 409, "DUPLICATE_TRANSACTION", { estado: "en_proceso" });
  let datos = {};
  if (r.idUsuario === idUsuario && r.idFactura) {
    const [f] = await db.select({ numero: facturas.numeroFactura }).from(facturas).where(eq(facturas.id, r.idFactura));
    datos = { factura_id: r.idFactura, numero_factura: f?.numero ?? null };
  }
  return new VentaError("Esta transacción ya fue procesada", 409, "DUPLICATE_TRANSACTION", { estado: "procesada", ...datos });
}

/**
 * Port de FacturasController::emitirFactura (parte local): deduplicación, validaciones, caja abierta, factura,
 * detalle, descuento de stock (StockService → salidaTx) y totales de caja, todo en UNA transacción.
 * La emisión fiscal se delega a `emitirFacturaSiat` (integracion-siat.ts).
 */
export async function registrarVenta(e: EntradaVenta, u: { id: number; puedeDescuentoEspecial: boolean }, req?: Request): Promise<ResultadoVenta> {
  if (!e.transaction_id || String(e.transaction_id).length > 64) throw new VentaError("transaction_id requerido (máx. 64).");
  // Antes que cualquier validación: reenviar una venta ya registrada debe responder "duplicada", aunque entretanto cambiara un precio.
  const previa = await leerReserva(e.transaction_id, u.id);
  if (previa && previa.estado !== "anulada" && !previa.abandonada) throw await errorDuplicada(e.transaction_id, u.id);
  if (!Array.isArray(e.productos) || !e.productos.length) throw new VentaError("La venta no tiene productos.");
  if (n(e.total) <= 0) throw new VentaError("No se puede emitir una factura con monto Bs 0. La normativa SIAT solo permite monto 0 cuando el medio de pago es Gift Card, el cual no está habilitado en este sistema.", 422, "ZERO_AMOUNT");
  if (e.codigo_excepcion != null && ![0, 1].includes(Number(e.codigo_excepcion))) throw new VentaError("codigo_excepcion inválido.");
  await validarPrecios(e, u.puedeDescuentoEspecial);

  // Se puede tomar una reserva nueva, "anulada" (la venta se revirtió) o abandonada. `created_at` queda como marca de
  // quién la tiene: la transacción de la venta solo sigue si la marca es la suya, así nunca se registra dos veces.
  const reserva = await db.insert(ventasTransacciones).values({ transactionId: e.transaction_id, idUsuario: u.id })
    .onConflictDoUpdate({
      target: ventasTransacciones.transactionId, set: { estado: "en_proceso", idUsuario: u.id, idFactura: null, createdAt: sql`now()` },
      setWhere: or(eq(ventasTransacciones.estado, "anulada"), abandonada(u.id)),
    }).returning({ marca: sql<string>`${ventasTransacciones.createdAt}::text` });
  if (!reserva.length) throw await errorDuplicada(e.transaction_id, u.id);
  const mia = and(eq(ventasTransacciones.transactionId, e.transaction_id), eq(ventasTransacciones.estado, "en_proceso"), sql`${ventasTransacciones.createdAt} = ${reserva[0].marca}::timestamp`);

  try {
    const suc = await sucursalActual();
    const out = await dbTx().transaction(async (tx) => {
      // Primero se bloquea la reserva hasta el commit: quien quiera reclamarla espera y la encuentra "procesada".
      const propia = await tx.select({ id: ventasTransacciones.transactionId }).from(ventasTransacciones).where(mia).for("update");
      if (!propia.length) throw await errorDuplicada(e.transaction_id, u.id);

      // Cliente (el 1 es CONSUMIDOR FINAL)
      const idCliente = n(e.id_cliente, 1) || 1;
      if (idCliente === 1) await tx.execute(sql`INSERT INTO clientes (id, tipo_documento, nit_ci, nombre, estado) VALUES (1, 'CI', '1', 'CONSUMIDOR FINAL', 'ACTIVO') ON CONFLICT DO NOTHING`);
      const [cli] = await tx.select().from(clientes).where(eq(clientes.id, idCliente)).limit(1);
      if (!cli) throw new VentaError(`Cliente no existe (ID: ${idCliente})`, 400, "CLIENT_NOT_FOUND");
      if (idCliente !== 1 && cli.estado !== "ACTIVO") throw new VentaError(`El cliente ${cli.nombre} está inactivado. Actívelo en Ventas → Clientes.`, 422, "CLIENT_INACTIVE");
      // Datos del cliente corregidos en la ventana de cobro
      if (idCliente !== 1) {
        const cambios: Partial<typeof clientes.$inferInsert> = {};
        const nombre = String(e.nombre_cliente ?? "").trim().slice(0, 255);
        if (nombre && nombre.toUpperCase() !== cli.nombre.toUpperCase()) cambios.nombre = nombre.toUpperCase();
        if (e.correo_cliente !== undefined) {
          const c = String(e.correo_cliente ?? "").trim().slice(0, 100);
          if (c !== (cli.correo ?? "")) cambios.correo = c || null;
        }
        if (e.complemento !== undefined && cli.tipoDocumento === "CI") {
          const c = String(e.complemento ?? "").trim().slice(0, 50);
          if (c !== (cli.complemento ?? "")) cambios.complemento = c || null;
        }
        if (Object.keys(cambios).length) {
          await tx.update(clientes).set({ ...cambios, updatedAt: new Date() }).where(eq(clientes.id, idCliente));
          Object.assign(cli, cambios);
        }
      }

      // Caja abierta (bloqueada: un cierre simultáneo espera a esta venta)
      const caja = ((await tx.execute(sql`SELECT id, sucursal_id FROM caja_sesiones WHERE id_usuario = ${u.id} AND estado = 'ABIERTA' ORDER BY id LIMIT 1 FOR UPDATE`)) as unknown as { rows: { id: number; sucursal_id: number | null }[] }).rows[0];
      if (!caja) throw new VentaError("Debe abrir una sesión de caja antes de emitir facturas", 400, "NO_OPEN_CASH");
      // El dinero de una venta entra a la caja de la misma sucursal de la que sale el stock
      if ((caja.sucursal_id ?? 1) !== suc) throw new VentaError("Su caja abierta es de otra sucursal. Cambie de sucursal o cierre esa caja.", 422, "CASH_OTHER_BRANCH");

      const tipoCfg = await configValor(tx, "factura_tipo_documento", "nota_venta");
      const esNota = e.es_nota_venta !== undefined ? !!e.es_nota_venta : tipoCfg !== "factura";
      const leyenda = ((await tx.execute(sql`SELECT descripcion FROM sin_catalogos WHERE catalogo = 'leyenda' ORDER BY random() LIMIT 1`)) as unknown as { rows: { descripcion: string }[] }).rows[0]?.descripcion ?? "";

      const m = { ef: n(e.monto_efectivo), qr: n(e.monto_qr), ta: n(e.monto_tarjeta), tr: n(e.monto_transferencia), de: n(e.monto_deposito) };
      const usd = n(e.monto_total_usd) > 0;
      const tc = n(e.tipo_cambio, 1) > 0 ? n(e.tipo_cambio, 1) : 1;
      const raw = String(e.numero_tarjeta ?? "").replace(/\D/g, "");
      const tarjeta = raw.length >= 8 ? raw.slice(0, 4) + "0".repeat(raw.length - 8) + raw.slice(-4) : null;

      // Descuento global a monto
      let descTipo = e.descuento_tipo ?? "BS";
      const descRaw = Math.max(0, n(e.descuento_valor));
      let descValor = descRaw;
      if (descTipo === "%" && descRaw > 0) {
        let sub = 0;
        for (const p of e.productos) {
          const br = n(p.precio) * Math.trunc(n(p.cantidad, 1));
          const dr = n(p.descuento_valor);
          const di = (p.descuento_tipo ?? "BS") === "%" ? (br * Math.max(0, Math.min(100, dr))) / 100 : Math.max(0, Math.min(br, dr));
          sub += br - di;
        }
        descValor = r2((sub * Math.min(100, descRaw)) / 100); descTipo = "BS";
      }

      // Venta hecha sin internet: la nota de venta conserva la hora en que se cobró.
      const cuando = new Date(esNota && e.fecha_venta_offline ? e.fecha_venta_offline : Date.now());
      const antiguedad = Date.now() - cuando.getTime();
      const fechaVenta = antiguedad >= 0 && antiguedad <= 7 * 86400_000 ? cuando : new Date();

      const [f] = await tx.insert(facturas).values({
        idCliente, idUsuario: u.id, idCajaSesion: caja.id, total: String(n(e.total)),
        estado: esNota ? "EMITIDA" : "PENDIENTE_SIAT", formaPago: formaPagoDe(m), fechaEmision: fechaVenta, fecha: fechaVenta,
        descuentoTipo: descTipo, descuentoValor: String(descValor),
        montoEfectivo: String(m.ef), montoQr: String(m.qr), montoTarjeta: String(m.ta), montoTransferencia: String(m.tr), montoDeposito: String(m.de),
        codigoMoneda: usd ? 2 : 1, tipoCambio: String(usd ? tc : 1), montoTotalMoneda: String(usd ? r2(n(e.total) / tc) : n(e.total)),
        numeroTarjeta: tarjeta, leyendaSeleccionada: leyenda, codigoEmisionSiat: 1,
        totalPagado: String(n(e.total)), totalSaldo: "0", fechaVencimiento: e.fecha_vencimiento ?? null,
        codigoExcepcion: e.codigo_excepcion ?? null, codigoPuntoVenta: e.codigo_punto_venta ?? 0,
        // snapshot del cliente (columnas cliente_* de la migración add_cliente_data_to_facturas)
        sucursalId: suc, clienteNitCi: cli.nitCi, clienteTipoDocumento: cli.tipoDocumento, clienteNombre: cli.nombre,
      }).returning({ id: facturas.id });
      // Notas de venta: NV-<id>. Las facturas reciben F-xxxxxx del módulo SIAT al emitir.
      const numero = esNota ? "NV-" + String(f.id).padStart(6, "0") : null;
      if (numero) await tx.update(facturas).set({ numeroFactura: numero }).where(eq(facturas.id, f.id));

      const venderVencidos = (await configValor(tx, "vender_vencidos", "0")) === "1";
      let sumaSub = 0;
      for (const p of e.productos) {
        const cant = Math.trunc(n(p.cantidad));
        const base = { idUsuario: u.id, sucursalId: suc, motivo: "VENTA", subtipo: "Factura", documentoReferencia: numero ?? `VENTA-${f.id}`, observacion: `Venta - ${numero ?? f.id}`, venderVencidos };
        let res;
        try { res = await salidaTx(tx, n(p.id), cant, { ...base, idLote: p.id_lote ?? null }); }
        catch (err) {
          // Lote insuficiente/no encontrado: SIN LOTE y luego FEFO (equivale al fallback FEFO del original).
          // Un lote vencido elegido a mano no se sustituye en silencio: se rechaza la venta.
          // El cajero eligió un lote: si ya no alcanza no se cambia por otro, se le avisa (solo las ventas hechas sin internet,
          // que ya se entregaron, toman stock de otro lote al sincronizar).
          if (!p.id_lote || (err instanceof Error && err.message.includes("vencido"))) throw err;
          if (!(esNota && e.fecha_venta_offline)) {
            const r = (await tx.execute(sql`SELECT l.numero_lote, l.cantidad_actual, pr."Nombre_comercial" AS nombre FROM lotes_medicamentos l JOIN productos pr ON pr.id = l.id_producto WHERE l.id = ${p.id_lote}`)) as unknown as { rows: { numero_lote: string; cantidad_actual: number; nombre: string }[] };
            const l = r.rows[0];
            if (l && Number(l.cantidad_actual) < cant && err instanceof Error) {
              err.message = `El stock del lote ${l.numero_lote} de ${l.nombre} no es suficiente: quedan ${Number(l.cantidad_actual)} y pides ${cant}.`;
            }
            throw err;
          }
          res = await salidaTx(tx, n(p.id), cant, { ...base, idLote: null });
        }
        const idLote = res.porciones.find((x) => x.id_lote)?.id_lote ?? null;
        const tipo = p.descuento_tipo ?? "BS";
        const bruto = n(p.precio) * cant;
        const dv = tipo === "%" ? (bruto * Math.max(0, Math.min(100, n(p.descuento_valor)))) / 100 : Math.max(0, Math.min(bruto, n(p.descuento_valor)));
        const sub = r2(bruto - dv); sumaSub += sub;
        const porLote = res.porciones.find((x) => x.id_lote);
        // El documento registra el lote del que realmente salió el stock, no el que envió el navegador.
        const fv = idLote ? ((await tx.execute(sql`SELECT fecha_vencimiento::text AS f FROM lotes_medicamentos WHERE id = ${idLote}`)) as unknown as { rows: { f: string }[] }).rows[0]?.f ?? null : null;
        await tx.insert(detalleFactura).values({
          numeroLote: porLote?.numero_lote ?? null, fechaVencimiento: fv,
          idFactura: f.id, idProducto: n(p.id), cantidad: String(cant), precioUnitario: String(n(p.precio)), descuentoTipo: tipo, descuentoValor: String(r2(dv)),
          esBonificacion: !!p.es_bonificacion, subtotal: String(sub), idLote, idStockLote: idLote,
        });
      }
      const total = Math.max(0, r2(sumaSub - descValor));
      await tx.update(facturas).set({ total: String(total) }).where(eq(facturas.id, f.id));
      await tx.update(cajaSesiones).set({
        totalVentas: sql`${cajaSesiones.totalVentas} + ${total}`, cantidadVentas: sql`${cajaSesiones.cantidadVentas} + 1`, updatedAt: new Date(),
      }).where(eq(cajaSesiones.id, caja.id));
      await tx.update(ventasTransacciones).set({ estado: "procesada", idFactura: f.id }).where(eq(ventasTransacciones.transactionId, e.transaction_id));
      return { id: f.id, numero, esNota, total, cliente: cli.nombre };
    });

    await auditar({ req, idUsuario: u.id, modulo: "ventas_facturacion", tabla: "facturas", registroId: out.id, operacion: "EMITIR_FACTURA", accion: "CREATE",
      despues: { total: out.total, descuento_global: e.descuento_valor ?? 0, items: e.productos.length, transaction_id: e.transaction_id, fecha_venta_offline: e.fecha_venta_offline ?? undefined } });

    await contabilizarVenta({ facturaId: out.id, total: out.total, cliente: out.cliente, idUsuario: u.id, sucursalId: suc });

    let siat: ResultadoEmisionSiat | undefined;
    if (!out.esNota) {
      siat = await emitirFacturaSiat(out.id, { idUsuario: u.id, pv: e.codigo_punto_venta ?? null, req });
    }
    let numero = out.numero;
    if (!numero) numero = (await db.select({ nf: facturas.numeroFactura }).from(facturas).where(eq(facturas.id, out.id)))[0]?.nf ?? null;
    return { factura_id: out.id, numero_factura: numero, tipo_documento: out.esNota ? "nota_venta" : "factura", total: out.total, siat };
  } catch (err) {
    // Si la venta se revirtió, se libera la reserva para reintentar con el mismo id. Solo la propia y aún "en_proceso":
    // un fallo posterior al commit la deja "procesada" y el reintento no vuelve a registrar la venta.
    await db.update(ventasTransacciones).set({ estado: "anulada" }).where(mia).catch(() => {});
    throw err;
  }
}
