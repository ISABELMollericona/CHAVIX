import {
  pgTable, serial, integer, varchar, text, timestamp, boolean, numeric, index, uniqueIndex,
} from "drizzle-orm/pg-core";

/**
 * Módulo 4 — Ventas, clientes, cotizaciones, devoluciones, caja y arqueo.
 * Origen: migraciones Laravel clientes, cotizaciones, detalle_cotizaciones, devoluciones_ventas,
 * caja_sesiones, caja_chica (con las columnas añadidas por migraciones posteriores).
 * `facturas` y `detalle_factura` viven en schema/siat.ts (las comparte el módulo SIAT).
 */
const tsAuto = () => ({ createdAt: timestamp("created_at").defaultNow(), updatedAt: timestamp("updated_at").defaultNow() });
const money = (n: string) => numeric(n, { precision: 12, scale: 2 }).default("0").notNull();

// ───────────── Clientes ─────────────
export const clientes = pgTable("clientes", {
  id: serial("id").primaryKey(),
  tipoDocumento: varchar("tipo_documento", { length: 20 }).default("NIT").notNull(),
  nitCi: varchar("nit_ci", { length: 50 }),
  nitVerificado: boolean("nit_verificado"),
  nitVerificadoFecha: timestamp("nit_verificado_fecha"),
  nitVerificadoMensaje: varchar("nit_verificado_mensaje", { length: 255 }),
  complemento: varchar("complemento", { length: 50 }),
  nombre: varchar("nombre", { length: 255 }).notNull(),
  correo: varchar("correo", { length: 100 }),
  telefono: varchar("telefono", { length: 30 }),
  estado: varchar("estado", { length: 20 }).default("ACTIVO").notNull(),
  ...tsAuto(),
}, (t) => [uniqueIndex("clientes_nit_ci_uq").on(t.nitCi)]);

// ───────────── Cotizaciones ─────────────
export const cotizaciones = pgTable("cotizaciones", {
  id: serial("id").primaryKey(),
  nroCotizacion: varchar("nro_cotizacion", { length: 20 }),
  idCliente: integer("id_cliente"),
  nitCi: varchar("nit_ci", { length: 30 }),
  nombreCliente: varchar("nombre_cliente", { length: 200 }),
  nroDocumento: varchar("nro_documento", { length: 50 }),
  glosa: text("glosa"),
  importe: money("importe"),
  descuento: money("descuento"),
  total: money("total"),
  tipoCambio: numeric("tipo_cambio", { precision: 8, scale: 2 }).default("6.96").notNull(),
  formaPago: varchar("forma_pago", { length: 100 }),
  ofertaValida: varchar("oferta_valida", { length: 100 }),
  disposicionEntrega: varchar("disposicion_entrega", { length: 200 }),
  lugarEntrega: varchar("lugar_entrega", { length: 300 }),
  estado: varchar("estado", { length: 20 }).default("VIGENTE").notNull(),
  idUsuario: integer("id_usuario"),
  sucursalId: integer("sucursal_id").default(1).notNull(),
  ...tsAuto(),
}, (t) => [index("cotizaciones_nro_idx").on(t.nroCotizacion), index("cotizaciones_suc_idx").on(t.sucursalId)]);

export const detalleCotizaciones = pgTable("detalle_cotizaciones", {
  id: serial("id").primaryKey(),
  idCotizacion: integer("id_cotizacion").notNull().references(() => cotizaciones.id, { onDelete: "cascade" }),
  idProducto: integer("id_producto"),
  cantidad: integer("cantidad").default(1).notNull(),
  precioUnitario: money("precio_unitario"),
  subTotal: money("sub_total"),
  ...tsAuto(),
}, (t) => [index("detalle_cotizaciones_cot_idx").on(t.idCotizacion)]);

// ───────────── Devoluciones de venta ─────────────
export const devolucionesVentas = pgTable("devoluciones_ventas", {
  id: serial("id").primaryKey(),
  idFactura: integer("id_factura").notNull(),
  idProducto: integer("id_producto").notNull(),
  cantidad: integer("cantidad").notNull(),
  motivo: varchar("motivo", { length: 255 }).notNull(),
  estado: varchar("estado", { length: 30 }).default("PENDIENTE_AUTORIZACION").notNull(), // PENDIENTE_AUTORIZACION|AUTORIZADA|RECHAZADA|FINALIZADA
  cantidadAprobada: integer("cantidad_aprobada"),
  observacion: text("observacion"),
  idUsuarioRegistra: integer("id_usuario_registra").notNull(),
  idUsuarioAutoriza: integer("id_usuario_autoriza"),
  fechaDevolucion: timestamp("fecha_devolucion").defaultNow().notNull(),
  fechaAutorizacion: timestamp("fecha_autorizacion"),
  fechaCompletacion: timestamp("fecha_completacion"),
  idNotaCredito: integer("id_nota_credito"),
  sucursalId: integer("sucursal_id").default(1).notNull(),
  ...tsAuto(),
}, (t) => [index("devoluciones_estado_fecha_idx").on(t.estado, t.fechaDevolucion), index("devoluciones_factura_idx").on(t.idFactura)]);

// ───────────── Caja: sesiones (arqueo). caja_chica vive en schema/finanzas.ts ─────────────
export const cajaSesiones = pgTable("caja_sesiones", {
  id: serial("id").primaryKey(),
  idUsuario: integer("id_usuario").notNull(),
  montoApertura: money("monto_apertura"),
  efectivoApertura: money("efectivo_apertura"),
  bancoQrApertura: money("banco_qr_apertura"),
  totalVentas: money("total_ventas"),
  totalDescuentos: money("total_descuentos"),
  cantidadVentas: integer("cantidad_ventas").default(0).notNull(),
  totalIngresos: money("total_ingresos"),
  totalEgresos: money("total_egresos"),
  montoCierre: numeric("monto_cierre", { precision: 12, scale: 2 }),
  efectivoCierre: numeric("efectivo_cierre", { precision: 12, scale: 2 }),
  bancoQrCierre: numeric("banco_qr_cierre", { precision: 12, scale: 2 }),
  diferencia: numeric("diferencia", { precision: 12, scale: 2 }),
  estado: varchar("estado", { length: 10 }).default("ABIERTA").notNull(), // ABIERTA|CERRADA
  observacionCierre: text("observacion_cierre"),
  fechaApertura: timestamp("fecha_apertura").defaultNow().notNull(),
  fechaCierre: timestamp("fecha_cierre"),
  sucursalId: integer("sucursal_id").default(1).notNull(),
  ...tsAuto(),
}, (t) => [index("caja_sesiones_usuario_estado_idx").on(t.idUsuario, t.estado), index("caja_sesiones_suc_idx").on(t.sucursalId)]);

// Sustituye a TransactionDeduplicationService (que usaba el caché de Laravel): sin estado compartido en Vercel,
// la reserva atómica es un INSERT ... ON CONFLICT DO NOTHING sobre la clave única.
export const ventasTransacciones = pgTable("ventas_transacciones", {
  transactionId: varchar("transaction_id", { length: 64 }).primaryKey(),
  idUsuario: integer("id_usuario"),
  estado: varchar("estado", { length: 20 }).default("en_proceso").notNull(), // en_proceso|procesada
  idFactura: integer("id_factura"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
