import {
  pgTable, serial, integer, smallint, bigserial, bigint, varchar, text, timestamp, date, numeric, boolean, jsonb,
  uniqueIndex, index,
} from "drizzle-orm/pg-core";

// ── Módulo 3: Compras y proveedores ──────────────────────────────────────────
// Origen: migraciones Laravel de proveedores, compras, detalle_compras, producto_proveedor, pedidos,
// detalle_pedidos, siat_compras, conceptos_pago y pagos_compras.
// Las columnas de stock/lotes (stock, lotes_medicamentos, movimientos_inventario) viven en inventario.ts.

const dec = (name: string, p = 12, s = 2) => numeric(name, { precision: p, scale: s });

export const proveedores = pgTable("proveedores", {
  id: serial("id").primaryKey(),
  tipoDocumento: varchar("tipo_documento", { length: 20 }).default("NIT").notNull(),
  numeroDocumento: varchar("numero_documento", { length: 50 }).notNull(),
  nombreFiscal: varchar("nombre_fiscal", { length: 200 }).notNull(),
  telefono: varchar("telefono", { length: 50 }),
  estado: varchar("estado", { length: 20 }).default("ACTIVO").notNull(),
  direccion: varchar("direccion", { length: 300 }),
  email: varchar("email", { length: 150 }),
  contacto: varchar("contacto", { length: 200 }),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (t) => [index("proveedores_doc_idx").on(t.numeroDocumento), index("proveedores_nombre_idx").on(t.nombreFiscal)]);

export const compras = pgTable("compras", {
  id: serial("id").primaryKey(),
  idProveedor: integer("id_proveedor").references(() => proveedores.id, { onDelete: "set null" }),
  nitProveedor: varchar("nit_proveedor", { length: 50 }),
  razonSocial: varchar("razon_social", { length: 200 }),
  nroFactura: varchar("nro_factura", { length: 50 }),
  fechaFactura: date("fecha_factura"),
  codigoAutorizacion: varchar("codigo_autorizacion", { length: 100 }),
  nroDuiDim: varchar("nro_dui_dim", { length: 50 }).default("0"),
  nroDocProveedor: varchar("nro_doc_proveedor", { length: 50 }),
  glosa: varchar("glosa", { length: 500 }),
  codigoControl: varchar("codigo_control", { length: 50 }).default("0"),
  importeTotal: dec("importe_total").default("0").notNull(),
  descuento: dec("descuento").default("0").notNull(),
  giftCard: dec("gift_card").default("0").notNull(),
  totalPagar: dec("total_pagar").default("0").notNull(),
  totalPagado: dec("total_pagado").default("0").notNull(),
  totalSaldo: dec("total_saldo").default("0").notNull(),
  importeIce: dec("importe_ice").default("0").notNull(),
  importeIehd: dec("importe_iehd").default("0").notNull(),
  importeIpj: dec("importe_ipj").default("0").notNull(),
  tasas: dec("tasas").default("0").notNull(),
  otroNoSujetoCreditoFiscal: dec("otro_no_sujeto_credito_fiscal").default("0").notNull(),
  importesExentos: dec("importes_exentos").default("0").notNull(),
  importeTasaCero: dec("importe_tasa_cero").default("0").notNull(),
  subTotal: dec("sub_total").default("0").notNull(),
  estado: varchar("estado", { length: 20 }).default("ACTIVO").notNull(), // ACTIVO | ANULADO
  formaPago: varchar("forma_pago", { length: 50 }),
  fechaVencimiento: date("fecha_vencimiento"),
  observacionMora: varchar("observacion_mora", { length: 300 }),
  estadoEnvio: varchar("estado_envio", { length: 30 }).default("Pendiente").notNull(),
  sucursalId: integer("sucursal_id").default(1),
  idUsuario: bigint("id_usuario", { mode: "number" }),
  responsableCompra: varchar("responsable_compra", { length: 100 }),
  tipoCambio: dec("tipo_cambio", 8).default("6.96").notNull(),
  conFactura: boolean("con_factura").default(false).notNull(),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (t) => [
  index("compras_fecha_idx").on(t.fechaFactura),
  index("compras_proveedor_idx").on(t.idProveedor),
  index("compras_estado_idx").on(t.estado),
]);

export const detalleCompras = pgTable("detalle_compras", {
  id: serial("id").primaryKey(),
  idCompra: integer("id_compra").notNull().references(() => compras.id, { onDelete: "cascade" }),
  idProducto: integer("id_producto"),
  idLote: integer("id_lote"),
  numeroLote: varchar("numero_lote", { length: 100 }),
  nombreProducto: varchar("nombre_producto", { length: 200 }),
  marca: varchar("marca", { length: 100 }),
  codigoBarras: varchar("codigo_barras", { length: 100 }),
  cantidad: integer("cantidad").default(1).notNull(),
  precioUnitario: dec("precio_unitario").default("0").notNull(),
  precioTotal: dec("precio_total").default("0").notNull(),
  precioVenta: dec("precio_venta").default("0").notNull(),
  fechaVencimiento: date("fecha_vencimiento"),
  activo: boolean("activo").default(true).notNull(), // false = línea reemplazada al editar la compra
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (t) => [index("detalle_compras_compra_idx").on(t.idCompra), index("detalle_compras_lote_idx").on(t.idLote), index("detalle_compras_numlote_idx").on(t.numeroLote)]);

export const productoProveedor = pgTable("producto_proveedor", {
  id: serial("id").primaryKey(),
  idProducto: integer("id_producto").notNull(),
  idProveedor: integer("id_proveedor").notNull(),
  codigoProveedor: varchar("codigo_proveedor", { length: 100 }),
  precioCompra: dec("precio_compra").notNull(),
  cantidadMinimaPedido: integer("cantidad_minima_pedido").default(1).notNull(),
  diasEntrega: integer("dias_entrega").default(0).notNull(),
  esPrincipal: boolean("es_principal").default(false).notNull(),
  activo: boolean("activo").default(true).notNull(),
  fechaUltimoPedido: timestamp("fecha_ultimo_pedido"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (t) => [uniqueIndex("producto_proveedor_uq").on(t.idProducto, t.idProveedor), index("producto_proveedor_principal_idx").on(t.esPrincipal)]);

export const pedidos = pgTable("pedidos", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  fecha: timestamp("fecha").defaultNow().notNull(),
  idProveedor: integer("id_proveedor"),
  proveedor: varchar("proveedor", { length: 255 }),
  total: dec("total", 15).default("0").notNull(),
  descuento: dec("descuento", 15).default("0").notNull(),
  sucursalId: integer("sucursal_id").default(1),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const detallePedidos = pgTable("detalle_pedidos", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  pedidoId: bigint("pedido_id", { mode: "number" }).notNull().references(() => pedidos.id, { onDelete: "cascade" }),
  idProducto: bigint("id_producto", { mode: "number" }),
  nombreProducto: varchar("nombre_producto", { length: 255 }),
  marca: varchar("marca", { length: 255 }),
  codigoBarras: varchar("codigo_barras", { length: 255 }),
  cantidad: integer("cantidad").default(1).notNull(),
  precioUnitario: dec("precio_unitario", 15).default("0").notNull(),
  precioTotal: dec("precio_total", 15).default("0").notNull(),
  precioVenta: dec("precio_venta", 15).default("0").notNull(),
  fechaVencimiento: date("fecha_vencimiento"),
  marcado: boolean("marcado").default(false).notNull(),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (t) => [index("detalle_pedidos_pedido_idx").on(t.pedidoId)]);

/** Registro de la recepción de compras en SIAT (Etapa XII). Lo consume el módulo SIAT. */
export const siatCompras = pgTable("siat_compras", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  compraId: integer("compra_id").references(() => compras.id, { onDelete: "set null" }),
  nitProveedor: varchar("nit_proveedor", { length: 15 }).notNull(),
  nombreProveedor: varchar("nombre_proveedor", { length: 255 }),
  cufProveedor: varchar("cuf_proveedor", { length: 100 }).notNull(),
  numeroFactura: varchar("numero_factura", { length: 50 }).notNull(),
  fechaFactura: date("fecha_factura").notNull(),
  montoBase: dec("monto_base", 15).notNull(),
  montoImpuesto: dec("monto_impuesto", 15).default("0").notNull(),
  montoTotal: dec("monto_total", 15).notNull(),
  tipoCompra: varchar("tipo_compra", { length: 20 }).default("BIEN").notNull(), // BIEN | SERVICIO | ACTIVO_FIJO
  cuis: varchar("cuis", { length: 20 }),
  cufd: varchar("cufd", { length: 100 }),
  codigoRecepcion: varchar("codigo_recepcion", { length: 100 }),
  estado: varchar("estado", { length: 20 }).default("PENDIENTE").notNull(), // PENDIENTE|ENVIADA|ACEPTADA|RECHAZADA|ERROR
  respuestaSiat: jsonb("respuesta_siat"),
  mensajeError: text("mensaje_error"),
  fechaRecepcion: timestamp("fecha_recepcion").defaultNow().notNull(),
  fechaEnvioSiat: timestamp("fecha_envio_siat"),
  fechaRespuestaSiat: timestamp("fecha_respuesta_siat"),
  intentos: smallint("intentos").default(0).notNull(),
  proximoReintento: timestamp("proximo_reintento"),
  usuarioId: bigint("usuario_id", { mode: "number" }),
  notas: text("notas"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (t) => [
  uniqueIndex("siat_compras_cuf_uq").on(t.cufProveedor),
  index("siat_compras_compra_idx").on(t.compraId),
  index("siat_compras_nit_estado_idx").on(t.nitProveedor, t.estado),
  index("siat_compras_fecha_idx").on(t.fechaFactura),
]);

// conceptos_pago y pagos_compras viven en finanzas.ts (misma tabla, sesión Finanzas).

/**
 * Sustituye al Cache de Laravel de CodigoCorreo (códigos de 6 dígitos por correo, hash con sal, un solo uso).
 * En Vercel no hay caché compartida entre invocaciones, por eso vive en la base.
 */
export const codigosVerificacion = pgTable("codigos_verificacion", {
  id: serial("id").primaryKey(),
  proposito: varchar("proposito", { length: 60 }).notNull(),
  clave: varchar("clave", { length: 160 }).notNull(),
  sal: varchar("sal", { length: 40 }).notNull(),
  hash: varchar("hash", { length: 128 }).notNull(),
  vence: timestamp("vence").notNull(),
  intentos: integer("intentos").default(0).notNull(),
  envios: jsonb("envios"), // marcas de tiempo (ms) de los envíos recientes, para el límite de envíos
  createdAt: timestamp("created_at").defaultNow(),
}, (t) => [uniqueIndex("codigos_verificacion_uq").on(t.proposito, t.clave)]);
