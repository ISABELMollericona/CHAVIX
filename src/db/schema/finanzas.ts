import {
  pgTable, serial, integer, bigserial, bigint, varchar, text, timestamp, date, boolean, numeric, index, uniqueIndex,
} from "drizzle-orm/pg-core";

/**
 * Módulo 6 — Finanzas y contabilidad.
 * Origen: migraciones Laravel create_contabilidad_tables, cuentas_por_cobrar/pagar, flujo_caja,
 * flujo_caja_movimientos, caja_chica, pagos_cobros, cobros_ingresos, pagos_compras/conceptos_pago,
 * movimientos_bancarios/conciliacion_bancaria y add_sucursal_to_* (sucursal_id DEFAULT 1).
 * Las referencias a facturas / clientes / compras / proveedores son enteros sin FK para no acoplar
 * el orden de migración con los módulos de Ventas y Compras.
 */

const ts = (n: string) => timestamp(n);
const tsAuto = () => ({ createdAt: ts("created_at").defaultNow(), updatedAt: ts("updated_at").defaultNow() });
const dec = (n: string, p = 12) => numeric(n, { precision: p, scale: 2 });
const sucursal = () => integer("sucursal_id").default(1).notNull();

// ───────────── Contabilidad ─────────────
export const planCuentas = pgTable("plan_cuentas", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  codigo: varchar("codigo", { length: 20 }).notNull(),
  nombre: varchar("nombre", { length: 255 }).notNull(),
  tipo: varchar("tipo", { length: 20 }).notNull(), // ACTIVO|PASIVO|PATRIMONIO|INGRESO|GASTO|COSTO
  naturaleza: varchar("naturaleza", { length: 20 }).notNull(), // DEUDORA|ACREEDORA
  nivel: integer("nivel").default(1).notNull(),
  idPadre: bigint("id_padre", { mode: "number" }),
  esDetalle: boolean("es_detalle").default(false).notNull(),
  estado: varchar("estado", { length: 20 }).default("ACTIVO").notNull(),
  ...tsAuto(),
}, (t) => [uniqueIndex("plan_cuentas_codigo_uq").on(t.codigo)]);

export const libroDiario = pgTable("libro_diario", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  numeroAsiento: integer("numero_asiento").notNull(),
  fecha: date("fecha").notNull(),
  glosa: varchar("glosa", { length: 500 }).notNull(),
  tipoAsiento: varchar("tipo_asiento", { length: 20 }).default("DIARIO").notNull(), // APERTURA|DIARIO|AJUSTE|CIERRE
  documentoReferencia: varchar("documento_referencia", { length: 100 }),
  totalDebe: dec("total_debe", 14).default("0").notNull(),
  totalHaber: dec("total_haber", 14).default("0").notNull(),
  estado: varchar("estado", { length: 20 }).default("BORRADOR").notNull(), // BORRADOR|APROBADO|ANULADO
  idUsuario: integer("id_usuario"),
  sucursalId: sucursal(),
  ...tsAuto(),
}, (t) => [index("libro_diario_fecha_idx").on(t.fecha), index("libro_diario_numero_idx").on(t.numeroAsiento)]);

export const detalleLibroDiario = pgTable("detalle_libro_diario", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  idAsiento: bigint("id_asiento", { mode: "number" }).notNull().references(() => libroDiario.id, { onDelete: "cascade" }),
  idCuenta: bigint("id_cuenta", { mode: "number" }).notNull().references(() => planCuentas.id, { onDelete: "restrict" }),
  glosaDetalle: varchar("glosa_detalle", { length: 255 }),
  debe: dec("debe", 14).default("0").notNull(),
  haber: dec("haber", 14).default("0").notNull(),
  activo: boolean("activo").default(true).notNull(), // las líneas reemplazadas al editar se inactivan, no se borran
  ...tsAuto(),
}, (t) => [index("detalle_ld_asiento_idx").on(t.idAsiento), index("detalle_ld_cuenta_idx").on(t.idCuenta)]);

// ───────────── Cuentas por cobrar / pagar ─────────────
export const cuentasPorCobrar = pgTable("cuentas_por_cobrar", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  idFactura: bigint("id_factura", { mode: "number" }).notNull(),
  idCliente: bigint("id_cliente", { mode: "number" }).notNull(),
  montoOriginal: dec("monto_original").notNull(),
  montoPagado: dec("monto_pagado").default("0").notNull(),
  montoPendiente: dec("monto_pendiente").notNull(),
  fechaVencimiento: date("fecha_vencimiento").notNull(),
  diasVencida: integer("dias_vencida"),
  estado: varchar("estado", { length: 20 }).default("PENDIENTE").notNull(), // PENDIENTE|VENCIDA|PAGADA
  observaciones: text("observaciones"),
  fechaCreacion: ts("fecha_creacion").defaultNow(),
  sucursalId: sucursal(),
  ...tsAuto(),
}, (t) => [index("cxc_cliente_idx").on(t.idCliente), index("cxc_estado_idx").on(t.estado), index("cxc_venc_idx").on(t.fechaVencimiento)]);

export const cuentasPorPagar = pgTable("cuentas_por_pagar", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  idCompra: bigint("id_compra", { mode: "number" }).notNull(),
  idProveedor: bigint("id_proveedor", { mode: "number" }).notNull(),
  montoOriginal: dec("monto_original").notNull(),
  montoPagado: dec("monto_pagado").default("0").notNull(),
  montoPendiente: dec("monto_pendiente").notNull(),
  fechaVencimiento: date("fecha_vencimiento").notNull(),
  diasVencida: integer("dias_vencida"),
  estado: varchar("estado", { length: 20 }).default("PENDIENTE").notNull(),
  observaciones: text("observaciones"),
  fechaCreacion: ts("fecha_creacion").defaultNow(),
  sucursalId: sucursal(),
  ...tsAuto(),
}, (t) => [index("cxp_proveedor_idx").on(t.idProveedor), index("cxp_estado_idx").on(t.estado), index("cxp_venc_idx").on(t.fechaVencimiento)]);

export const pagosCobros = pgTable("pagos_cobros", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  idCuentaPorCobrar: bigint("id_cuenta_por_cobrar", { mode: "number" }).references(() => cuentasPorCobrar.id, { onDelete: "cascade" }),
  idCuentaPorPagar: bigint("id_cuenta_por_pagar", { mode: "number" }).references(() => cuentasPorPagar.id, { onDelete: "cascade" }),
  tipoPago: varchar("tipo_pago", { length: 10 }).notNull(), // COBRO|PAGO
  monto: dec("monto").notNull(),
  referenciaPago: varchar("referencia_pago", { length: 255 }),
  medioPago: varchar("medio_pago", { length: 20 }).notNull(), // EFECTIVO|CHEQUE|TRANSFERENCIA|TARJETA
  numeroDocumento: varchar("numero_documento", { length: 255 }),
  fechaPago: ts("fecha_pago").defaultNow(),
  estado: varchar("estado", { length: 20 }).default("REGISTRADO").notNull(),
  observaciones: text("observaciones"),
  sucursalId: sucursal(),
  ...tsAuto(),
}, (t) => [index("pagos_cobros_tipo_idx").on(t.tipoPago), index("pagos_cobros_fecha_idx").on(t.fechaPago)]);

// ───────────── Cobros e ingresos / pagos y compras ─────────────
export const cobrosIngresos = pgTable("cobros_ingresos", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  numeroFactura: varchar("numero_factura", { length: 50 }).notNull(),
  cliente: varchar("cliente", { length: 200 }).notNull(),
  idFactura: bigint("id_factura", { mode: "number" }),
  idCliente: bigint("id_cliente", { mode: "number" }),
  monto: dec("monto").notNull(),
  medioPago: varchar("medio_pago", { length: 20 }).notNull(), // EFECTIVO|TRANSFERENCIA|QR|TARJETA|CHEQUE
  referencia: varchar("referencia", { length: 200 }),
  observaciones: text("observaciones"),
  estado: varchar("estado", { length: 20 }).default("REGISTRADO").notNull(),
  idUsuario: bigint("id_usuario", { mode: "number" }),
  sucursalId: sucursal(),
  ...tsAuto(),
}, (t) => [index("cobros_ing_factura_idx").on(t.numeroFactura), index("cobros_ing_estado_idx").on(t.estado)]);

export const conceptosPago = pgTable("conceptos_pago", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  nombre: varchar("nombre", { length: 200 }).notNull(),
  activo: boolean("activo").default(true).notNull(),
  idUsuario: bigint("id_usuario", { mode: "number" }),
  ...tsAuto(),
});

export const pagosCompras = pgTable("pagos_compras", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  fecha: date("fecha").notNull(),
  nroDocumento: varchar("nro_documento", { length: 100 }),
  pagarA: varchar("pagar_a", { length: 200 }).notNull(),
  idConcepto: bigint("id_concepto", { mode: "number" }),
  conceptoTexto: varchar("concepto_texto", { length: 200 }),
  glosa: text("glosa"),
  responsable: varchar("responsable", { length: 200 }),
  efectivoReferencia: varchar("efectivo_referencia", { length: 200 }),
  efectivoBs: dec("efectivo_bs").default("0").notNull(),
  efectivoSus: dec("efectivo_sus").default("0").notNull(),
  tarjetaReferencia: varchar("tarjeta_referencia", { length: 200 }),
  tarjetaBs: dec("tarjeta_bs").default("0").notNull(),
  tarjetaSus: dec("tarjeta_sus").default("0").notNull(),
  totalBs: dec("total_bs").default("0").notNull(),
  totalSus: dec("total_sus").default("0").notNull(),
  estado: varchar("estado", { length: 20 }).default("REGISTRADO").notNull(),
  idUsuario: bigint("id_usuario", { mode: "number" }),
  sucursalId: sucursal(),
  ...tsAuto(),
}, (t) => [index("pagos_compras_fecha_idx").on(t.fecha), index("pagos_compras_estado_idx").on(t.estado)]);

// ───────────── Flujo de caja ─────────────
export const flujoCaja = pgTable("flujo_caja", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  fecha: date("fecha").notNull(),
  diaSemana: varchar("dia_semana", { length: 30 }),
  saldoInicial: dec("saldo_inicial", 14).notNull(),
  ingresosOperacionales: dec("ingresos_operacionales", 14).notNull(),
  egresosOperacionales: dec("egresos_operacionales", 14).notNull(),
  ingresosNoOperacionales: dec("ingresos_no_operacionales", 14).default("0").notNull(),
  egresosNoOperacionales: dec("egresos_no_operacionales", 14).default("0").notNull(),
  saldoFinal: dec("saldo_final", 14).notNull(),
  proyectado: boolean("proyectado").default(false).notNull(),
  observaciones: text("observaciones"),
  sucursalId: sucursal(),
  ...tsAuto(),
}, (t) => [uniqueIndex("flujo_caja_fecha_uq").on(t.fecha), index("flujo_caja_proy_idx").on(t.proyectado)]);

export const flujoCajaMovimientos = pgTable("flujo_caja_movimientos", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  fecha: date("fecha").notNull(),
  tipo: varchar("tipo", { length: 10 }).notNull(), // INGRESO|SALIDA
  nroDocumento: varchar("nro_documento", { length: 100 }),
  nroFactura: varchar("nro_factura", { length: 100 }),
  deudorAcreedor: varchar("deudor_acreedor", { length: 200 }),
  concepto: varchar("concepto", { length: 200 }),
  glosa: text("glosa"),
  metodoPago: varchar("metodo_pago", { length: 20 }).default("EFECTIVO").notNull(),
  monto: dec("monto").notNull(),
  responsable: varchar("responsable", { length: 200 }),
  estado: varchar("estado", { length: 20 }).default("ACTIVO").notNull(), // ACTIVO|ANULADO
  idUsuario: bigint("id_usuario", { mode: "number" }),
  sucursalId: sucursal(),
  ...tsAuto(),
}, (t) => [index("fcm_fecha_idx").on(t.fecha), index("fcm_tipo_idx").on(t.tipo), index("fcm_estado_idx").on(t.estado)]);

// ───────────── Caja chica ─────────────
export const cajaChica = pgTable("caja_chica", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  idUsuario: integer("id_usuario").notNull(),
  numeroComprobante: varchar("numero_comprobante", { length: 255 }),
  montoFondo: dec("monto_fondo").notNull(),
  beneficiario: varchar("beneficiario", { length: 255 }).notNull(),
  concepto: varchar("concepto", { length: 255 }).notNull(),
  montoGasto: dec("monto_gasto"),
  documentoSoporte: varchar("documento_soporte", { length: 255 }),
  estado: varchar("estado", { length: 20 }).default("PENDIENTE").notNull(), // PENDIENTE|APROBADO|PAGADO|RECHAZADO
  fechaSolicitud: ts("fecha_solicitud").defaultNow(),
  fechaPago: ts("fecha_pago"),
  observaciones: text("observaciones"),
  sucursalId: sucursal(),
  ...tsAuto(),
}, (t) => [index("caja_chica_usuario_idx").on(t.idUsuario), index("caja_chica_estado_idx").on(t.estado)]);

// ───────────── Conciliación bancaria ─────────────
export const movimientosBancarios = pgTable("movimientos_bancarios", {
  id: serial("id").primaryKey(),
  numeroTransaccion: varchar("numero_transaccion", { length: 100 }).notNull(),
  numeroCuenta: varchar("numero_cuenta", { length: 50 }).notNull(),
  descripcion: varchar("descripcion", { length: 255 }).notNull(),
  monto: dec("monto", 14).notNull(),
  tipo: varchar("tipo", { length: 20 }).notNull(), // DEPOSITO|RETIRO (el controlador usa estos valores)
  fechaMovimiento: date("fecha_movimiento").notNull(),
  fechaRegistro: ts("fecha_registro").defaultNow(),
  sucursalId: sucursal(),
  ...tsAuto(),
}, (t) => [uniqueIndex("mov_banc_trans_uq").on(t.numeroTransaccion), index("mov_banc_fecha_idx").on(t.fechaMovimiento, t.numeroCuenta)]);

export const conciliacionBancaria = pgTable("conciliacion_bancaria", {
  id: serial("id").primaryKey(),
  idMovimientoBanco: integer("id_movimiento_banco").notNull(),
  idFactura: integer("id_factura"),
  idCompra: integer("id_compra"),
  estado: varchar("estado", { length: 30 }).default("PENDIENTE").notNull(), // PENDIENTE|CONCILIADA|VARIACION_PENDIENTE
  diferencia: dec("diferencia", 14).default("0").notNull(),
  observacionProblema: text("observacion_problema"),
  fechaConciliacion: ts("fecha_conciliacion"),
  idUsuario: integer("id_usuario"),
  sucursalId: sucursal(),
  ...tsAuto(),
}, (t) => [index("conc_banc_estado_idx").on(t.estado), index("conc_banc_mov_idx").on(t.idMovimientoBanco)]);
