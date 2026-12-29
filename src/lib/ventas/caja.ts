import { sql, eq, ne, and, desc, gte, lte, inArray } from "drizzle-orm";
import { db } from "@/db";
import { dbTx } from "@/db/tx";
import { cajaSesiones, facturas, clientes, usuarios } from "@/db/schema";
import { VentaError, n, r2 } from "./comun";
import { devolucionesDeSesiones, SIN_DEVOLUCIONES } from "./efectos-factura";

/** Devuelto por notas de crédito en una sesión. En las abiertas se suma a los egresos; al cerrar queda guardado en total_egresos. */
const devueltoEn = async (id: number) => (await devolucionesDeSesiones([id])).get(id) ?? SIN_DEVOLUCIONES;

type Rows<T> = { rows: T[] };

async function statsSesion(id: number) {
  const r = (await db.execute(sql`SELECT COUNT(*)::int AS cantidad, COALESCE(SUM(total),0)::float AS total_ventas,
      COALESCE(SUM(total) - SUM(COALESCE(monto_qr,0)),0)::float AS total_efectivo, COALESCE(SUM(COALESCE(monto_qr,0)),0)::float AS total_qr
    FROM facturas WHERE id_caja_sesion = ${id} AND estado <> 'ANULADA'`)) as unknown as Rows<Record<string, number>>;
  return r.rows[0];
}

/** Sesión abierta del usuario con totales recalculados desde las facturas (EMITIDA + error; sin ANULADA). */
export async function sesionActual(idUsuario: number) {
  const [s] = await db.select().from(cajaSesiones).where(and(eq(cajaSesiones.idUsuario, idUsuario), eq(cajaSesiones.estado, "ABIERTA"))).limit(1);
  if (!s) return null;
  const st = await statsSesion(s.id);
  const totalVentas = r2(st.total_ventas);
  const devuelto = await devueltoEn(s.id);
  const egresos = r2(n(s.totalEgresos) + devuelto.total);
  return {
    ...s, total_devoluciones: devuelto.total, total_ventas: totalVentas, cantidad_ventas: st.cantidad,
    total_esperado: r2(n(s.montoApertura) + totalVentas + n(s.totalIngresos) - egresos),
    efectivo_esperado: r2(n(s.efectivoApertura) + n(st.total_efectivo) - devuelto.efectivo),
    banco_qr_esperado: r2(n(s.bancoQrApertura) + n(st.total_qr) - devuelto.qr),
    // alias camelCase→snake para la UI
    id_usuario: s.idUsuario, monto_apertura: s.montoApertura, efectivo_apertura: s.efectivoApertura, banco_qr_apertura: s.bancoQrApertura,
    total_ingresos: s.totalIngresos, total_egresos: egresos, total_descuentos: s.totalDescuentos, estado: s.estado, fecha_apertura: s.fechaApertura,
    created_at: s.fechaApertura, // la UI de Caja y Arqueo muestra "Desde" con created_at
  };
}

/** Cada monto (total, efectivo, banco/QR) debe caber en numeric(12,2) y no ser negativo. */
function validarMontos(...montos: unknown[]) {
  if (montos.some((m) => !(n(m) >= 0 && n(m) < 1e10))) throw new VentaError("Los montos no pueden ser negativos ni mayores a 9.999.999.999,99.");
}

export async function abrirCaja(idUsuario: number, d: { monto_apertura: number; efectivo_apertura?: number; banco_qr_apertura?: number }, sucursalId: number) {
  if (!(n(d.monto_apertura, -1) >= 0)) throw new VentaError("El monto de apertura es obligatorio y debe ser >= 0.");
  validarMontos(d.monto_apertura, d.efectivo_apertura, d.banco_qr_apertura);
  return dbTx().transaction(async (tx) => {
    await tx.execute(sql`SELECT id FROM usuarios WHERE id = ${idUsuario} FOR UPDATE`);
    const ex = (await tx.execute(sql`SELECT id FROM caja_sesiones WHERE id_usuario = ${idUsuario} AND estado = 'ABIERTA' LIMIT 1`)) as unknown as Rows<{ id: number }>;
    if (ex.rows.length) throw new VentaError("Ya tiene una sesión de caja abierta.");
    const [s] = await tx.insert(cajaSesiones).values({
      idUsuario, montoApertura: String(n(d.monto_apertura)), efectivoApertura: String(n(d.efectivo_apertura)), bancoQrApertura: String(n(d.banco_qr_apertura)),
      estado: "ABIERTA", sucursalId,
    }).returning();
    return s;
  });
}

export async function cerrarCaja(idUsuario: number, d: { monto_cierre: number; efectivo_cierre?: number; banco_qr_cierre?: number; observacion?: string }) {
  if (!(n(d.monto_cierre, -1) >= 0)) throw new VentaError("El monto de cierre es obligatorio y debe ser >= 0.");
  validarMontos(d.monto_cierre, d.efectivo_cierre, d.banco_qr_cierre);
  return dbTx().transaction(async (tx) => {
    const fila = (await tx.execute(sql`SELECT id FROM caja_sesiones WHERE id_usuario = ${idUsuario} AND estado = 'ABIERTA' LIMIT 1 FOR UPDATE`)) as unknown as Rows<{ id: number }>;
    if (!fila.rows[0]) throw new VentaError("No tiene caja abierta.");
    const [s] = await tx.select().from(cajaSesiones).where(eq(cajaSesiones.id, fila.rows[0].id));
    const st = ((await tx.execute(sql`SELECT COUNT(*)::int AS cantidad, COALESCE(SUM(total),0)::float AS total FROM facturas WHERE id_caja_sesion = ${s.id} AND estado <> 'ANULADA'`)) as unknown as Rows<{ cantidad: number; total: number }>).rows[0];
    const ventas = r2(st.total);
    const egresos = r2(n(s.totalEgresos) + (await devueltoEn(s.id)).total);
    const esperado = r2(n(s.montoApertura) + ventas + n(s.totalIngresos) - egresos);
    const diferencia = r2(n(d.monto_cierre) - esperado);
    await tx.update(cajaSesiones).set({
      totalVentas: String(ventas), totalEgresos: String(egresos), totalDescuentos: "0", cantidadVentas: st.cantidad, montoCierre: String(n(d.monto_cierre)),
      efectivoCierre: String(n(d.efectivo_cierre)), bancoQrCierre: String(n(d.banco_qr_cierre)), diferencia: String(diferencia),
      estado: "CERRADA", observacionCierre: d.observacion ?? "", fechaCierre: new Date(), updatedAt: new Date(),
    }).where(eq(cajaSesiones.id, s.id));
    return { id: s.id, antes: { estado: "ABIERTA" }, arqueo: {
      monto_apertura: s.montoApertura, total_ventas: ventas, cantidad_ventas: st.cantidad, total_ingresos: s.totalIngresos,
      total_egresos: egresos, total_esperado: esperado, monto_cierre: n(d.monto_cierre), diferencia } };
  });
}

export async function historial(f: { estado?: string | null; fecha_desde?: string | null; fecha_hasta?: string | null }) {
  const conds = [];
  if (f.estado && f.estado !== "TODOS") conds.push(eq(cajaSesiones.estado, f.estado));
  if (f.fecha_desde) conds.push(gte(sql`(${cajaSesiones.createdAt} - interval '4 hours')::date`, sql`${f.fecha_desde}::date`));
  if (f.fecha_hasta) conds.push(lte(sql`(${cajaSesiones.createdAt} - interval '4 hours')::date`, sql`${f.fecha_hasta}::date`));
  const rows = await db.select({ s: cajaSesiones, nombre: usuarios.nombre, apellidos: usuarios.apellidos })
    .from(cajaSesiones).leftJoin(usuarios, eq(usuarios.id, cajaSesiones.idUsuario)).where(conds.length ? and(...conds) : undefined).orderBy(desc(cajaSesiones.createdAt));
  const iso = (d: Date | null) => (d ? new Date(d.getTime() - 4 * 3600e3).toISOString().slice(0, 19) + "-04:00" : "-"); // America/La_Paz = UTC-4
  // El total guardado de una caja abierta no descuenta las anulaciones: se recalcula desde las facturas. El de una cerrada es la foto del arqueo.
  const abiertas = rows.filter(({ s }) => s.estado === "ABIERTA").map(({ s }) => s.id);
  const vivos = abiertas.length
    ? await db.select({ id: facturas.idCajaSesion, cantidad: sql<number>`count(*)::int`, total: sql<number>`coalesce(sum(${facturas.total}),0)::float` })
      .from(facturas).where(and(inArray(facturas.idCajaSesion, abiertas), ne(facturas.estado, "ANULADA"))).groupBy(facturas.idCajaSesion)
    : [];
  const devueltos = await devolucionesDeSesiones(abiertas);
  const vivo = (s: { id: number; estado: string; totalVentas: string; cantidadVentas: number }) => {
    if (s.estado !== "ABIERTA") return { total_ventas: s.totalVentas, cantidad_ventas: s.cantidadVentas };
    const v = vivos.find((x) => x.id === s.id);
    return { total_ventas: r2(n(v?.total)).toFixed(2), cantidad_ventas: v?.cantidad ?? 0 };
  };
  return rows.map(({ s, nombre, apellidos }) => ({
    id: s.id, id_usuario: s.idUsuario, usuario_nombre: nombre ? `${nombre} ${apellidos ?? ""}`.trim() : "Sin usuario", sucursal: null,
    monto_apertura: s.montoApertura, monto_cierre: s.montoCierre, efectivo_cierre: s.efectivoCierre, banco_qr_cierre: s.bancoQrCierre,
    estado: s.estado, created_at: s.createdAt, updated_at: s.updatedAt, ...vivo(s),
    observacion_cierre: s.observacionCierre, fecha_apertura: iso(s.fechaApertura), fecha_cierre: iso(s.fechaCierre),
    efectivo_apertura: s.efectivoApertura, banco_qr_apertura: s.bancoQrApertura, total_descuentos: s.totalDescuentos,
    total_ingresos: s.totalIngresos, total_egresos: devueltos.has(s.id) ? r2(n(s.totalEgresos) + devueltos.get(s.id)!.total).toFixed(2) : s.totalEgresos, diferencia: s.diferencia,
  }));
}

const colsVenta = { id: facturas.id, numero_factura: facturas.numeroFactura, fecha: facturas.fecha, fecha_emision: facturas.fechaEmision, total: facturas.total,
  estado: facturas.estado, forma_pago: facturas.formaPago, monto_efectivo: facturas.montoEfectivo, monto_qr: facturas.montoQr, id_cliente: facturas.idCliente, cliente_nombre: clientes.nombre };

async function ventasDe(idSesion: number) {
  const rows = await db.select(colsVenta).from(facturas).leftJoin(clientes, eq(clientes.id, facturas.idCliente)).where(eq(facturas.idCajaSesion, idSesion)).orderBy(desc(facturas.fechaEmision));
  return rows.map((r) => ({ ...r, cliente: r.cliente_nombre ? { id: r.id_cliente, nombre: r.cliente_nombre } : null }));
}

export async function detalleSesion(id: number) {
  if (!Number.isInteger(id) || id <= 0 || id > 2147483647) throw new VentaError("Sesión no encontrada", 404);
  const [s] = await db.select().from(cajaSesiones).where(eq(cajaSesiones.id, id));
  if (!s) throw new VentaError("Sesión no encontrada", 404);
  const [u] = await db.select({ id: usuarios.id, nombre: usuarios.nombre, apellidos: usuarios.apellidos }).from(usuarios).where(eq(usuarios.id, s.idUsuario));
  const ventas = await ventasDe(id);
  const suma = (arr: typeof ventas, k: "total" | "monto_qr") => r2(arr.reduce((a, v) => a + n(v[k]), 0));
  const em = ventas.filter((v) => v.estado === "EMITIDA"), er = ventas.filter((v) => v.estado === "error"), an = ventas.filter((v) => v.estado === "ANULADA");
  // Igual que el arqueo: cuenta toda venta no anulada (EMITIDA, PENDIENTE_SIAT, VALIDA, OBSERVADA).
  const ok = ventas.filter((v) => v.estado !== "ANULADA");
  const resumen = {
    total_emitidas: suma(em, "total"), cant_emitidas: em.length, total_error: suma(er, "total"), cant_error: er.length, total_anuladas: suma(an, "total"), cant_anuladas: an.length,
    contado: suma(ok.filter((v) => v.forma_pago === "CONTADO"), "total"), credito: suma(ok.filter((v) => v.forma_pago === "CREDITO"), "total"),
    ventas_efectivo: r2(ok.reduce((a, v) => a + n(v.total) - n(v.monto_qr), 0)), ventas_qr: suma(ok, "monto_qr"),
  };
  // una caja cerrada muestra la foto del arqueo; a la abierta se le suman las devoluciones de ahora
  const devuelto = s.estado === "ABIERTA" ? (await devueltoEn(id)).total : 0;
  const egresos = s.estado === "ABIERTA" ? r2(n(s.totalEgresos) + devuelto).toFixed(2) : s.totalEgresos;
  // alias snake_case: la UI de Caja y Arqueo lee fecha_apertura, monto_apertura, etc.
  const alias = { id_usuario: s.idUsuario, fecha_apertura: s.fechaApertura, fecha_cierre: s.fechaCierre, created_at: s.createdAt, monto_apertura: s.montoApertura, monto_cierre: s.montoCierre, efectivo_apertura: s.efectivoApertura, banco_qr_apertura: s.bancoQrApertura, efectivo_cierre: s.efectivoCierre, banco_qr_cierre: s.bancoQrCierre, total_ingresos: s.totalIngresos, total_egresos: egresos, total_devoluciones: devuelto, total_descuentos: s.totalDescuentos, observacion_cierre: s.observacionCierre,
    total_ventas: s.estado === "ABIERTA" ? suma(ok, "total") : s.totalVentas, cantidad_ventas: s.estado === "ABIERTA" ? ok.length : s.cantidadVentas };
  return { sesion: { ...s, ...alias, usuario: u ?? null }, ventas, resumen };
}

export async function ventasSesionActual(idUsuario: number) {
  const [s] = await db.select().from(cajaSesiones).where(and(eq(cajaSesiones.idUsuario, idUsuario), eq(cajaSesiones.estado, "ABIERTA"))).limit(1);
  if (!s) return { ventas: [], resumen: null };
  const ventas = await ventasDe(s.id);
  const validas = ventas.filter((v) => v.estado !== "ANULADA"), anuladas = ventas.filter((v) => v.estado === "ANULADA");
  const totalV = r2(validas.reduce((a, v) => a + n(v.total), 0)), qr = r2(validas.reduce((a, v) => a + n(v.monto_qr), 0)), ef = r2(totalV - qr);
  const devuelto = await devueltoEn(s.id);
  return { ventas, resumen: {
    total_emitidas: totalV, cant_emitidas: validas.length, total_error: 0, cant_error: 0,
    total_anuladas: r2(anuladas.reduce((a, v) => a + n(v.total), 0)), cant_anuladas: anuladas.length,
    monto_apertura: s.montoApertura, efectivo_apertura: s.efectivoApertura, banco_qr_apertura: s.bancoQrApertura, ventas_efectivo: ef, ventas_qr: qr,
    total_devoluciones: devuelto.total, total_esperado: r2(n(s.montoApertura) + totalV + n(s.totalIngresos) - n(s.totalEgresos) - devuelto.total),
    efectivo_esperado: r2(n(s.efectivoApertura) + ef - devuelto.efectivo), banco_qr_esperado: r2(n(s.bancoQrApertura) + qr - devuelto.qr) } };
}
