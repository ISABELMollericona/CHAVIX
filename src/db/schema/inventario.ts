import {
  pgTable, serial, integer, varchar, text, timestamp, boolean, numeric, date, uniqueIndex, index,
} from "drizzle-orm/pg-core";

// ── Catálogos ────────────────────────────────────────────────────────────────
export const categoria = pgTable("categoria", {
  id: serial("id").primaryKey(),
  nombre: varchar("nombre", { length: 100 }).notNull(),
  descripcion: varchar("descripcion", { length: 255 }),
  mostrarEnTienda: boolean("mostrar_en_tienda").default(true).notNull(),
  estado: varchar("estado", { length: 20 }).default("ACTIVO").notNull(),
});

export const subcategoria = pgTable("subcategoria", {
  id: serial("id").primaryKey(),
  nombre: varchar("nombre", { length: 100 }).notNull(),
  descripcion: varchar("descripcion", { length: 255 }),
  mostrarEnTienda: boolean("mostrar_en_tienda").default(true).notNull(),
  estado: varchar("estado", { length: 20 }).default("ACTIVO").notNull(),
  idCategoria: integer("id_categoria").notNull().references(() => categoria.id),
});

export const marca = pgTable("marca", {
  id: serial("id").primaryKey(),
  nombre: varchar("nombre", { length: 100 }).notNull(),
  descripcion: varchar("descripcion", { length: 255 }),
  mostrarEnTienda: boolean("mostrar_en_tienda").default(true).notNull(),
  estado: varchar("estado", { length: 20 }).default("ACTIVO").notNull(),
});

export const laboratorios = pgTable("laboratorios", {
  id: serial("id").primaryKey(),
  nombre: varchar("nombre", { length: 100 }).notNull(),
  estado: varchar("estado", { length: 20 }).default("ACTIVO"),
});

export const formaFarmaceutica = pgTable("forma_farmaceutica", {
  id: serial("id").primaryKey(),
  nombre: varchar("nombre", { length: 100 }).notNull(),
  estado: varchar("estado", { length: 20 }).default("ACTIVO"),
});

export const unidadMedida = pgTable("unidad_medida", {
  id: serial("id").primaryKey(),
  codigoSiat: varchar("codigo_siat", { length: 20 }),
  nombre: varchar("nombre", { length: 50 }).notNull(),
  abreviatura: varchar("abreviatura", { length: 10 }),
  estado: varchar("estado", { length: 20 }).default("ACTIVO").notNull(),
  creadoPor: varchar("creado_por", { length: 100 }),
  actualizadoPor: varchar("actualizado_por", { length: 100 }),
  fechaCreacion: timestamp("fecha_creacion"),
});

export const accionesTerapeuticas = pgTable("acciones_terapeuticas", {
  id: serial("id").primaryKey(),
  nombre: varchar("nombre", { length: 255 }).notNull(),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const principiosActivos = pgTable("principios_activos", {
  id: serial("id").primaryKey(),
  nombre: varchar("nombre", { length: 255 }).notNull(),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// ── Productos ────────────────────────────────────────────────────────────────
export const productos = pgTable("productos", {
  id: serial("id").primaryKey(),
  codigo: varchar("codigo", { length: 255 }).notNull(),
  nombreComercial: varchar("Nombre_comercial", { length: 255 }).notNull().default(""),
  nombreGenerico: varchar("Nombre_generico", { length: 255 }).default(""),
  concentracion: varchar("Concentracion", { length: 255 }).default(""),
  accionTerapeutica: varchar("Accion_terapeutica", { length: 255 }).default(""),
  presentacion: varchar("Presentacion", { length: 255 }).default(""),
  precioCompra: numeric("Precio_compra", { precision: 12, scale: 2 }).default("0"),
  codBarras: varchar("Cod_barrras", { length: 45 }).default(""),
  registroSanitario: varchar("registro_sanitario", { length: 255 }).default(""),
  margenUtilidad: numeric("Margen_utilidad", { precision: 12, scale: 2 }).default("0"),
  precioVenta: numeric("Precio_venta", { precision: 12, scale: 2 }).default("0"),
  codImpuestosNacionales: varchar("cod_impuestos_nacionales", { length: 255 }),
  codigoProductoSin: varchar("codigo_producto_sin", { length: 20 }),
  productoImpuestos: varchar("producto_impuestos", { length: 255 }),
  codigoActividad: varchar("codigo_actividad", { length: 255 }),
  cantMinimaPedido: integer("Cant_minima_pedido").default(0),
  cantMaxInventario: integer("Cant_max_inventario").default(0),
  tiempoSinMovimiento: integer("Tiempo_sin_movimiento").default(0),
  cantMinInventario: integer("Cant_min_inventario").default(0),
  alertaCaducidadDias: integer("Alerta_caducidad_dias").default(0),
  codNandina: varchar("Cod_nandina", { length: 255 }).default(""),
  controlInventario: boolean("Control_inventario").default(false),
  recetaMedica: boolean("receta_medica").default(false),
  favorito: boolean("favorito").default(false),
  granel: boolean("Granel").default(false),
  medicamentoControlado: boolean("Medicamento_controlado").default(false),
  soloCompra: boolean("Solo_compra").default(false),
  mostrarEnTienda: boolean("mostrar_en_tienda").default(false),
  estado: varchar("estado", { length: 20 }).default("ACTIVO").notNull(),
  idCategoria: integer("id_categoria"),
  idSubcategoria: integer("id_subcategoria"),
  idFormaFarmaceutica: integer("id_forma_farmaceutica"),
  idMarca: integer("id_marca"),
  idLaboratorio: integer("id_laboratorio"),
  idUnidadMedida: integer("id_unidad_medida"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (t) => [index("productos_codigo_idx").on(t.codigo), index("productos_barras_idx").on(t.codBarras)]);

export const productoAccionTerapeutica = pgTable("producto_accion_terapeutica", {
  id: serial("id").primaryKey(),
  idProducto: integer("id_producto").notNull(),
  idAccionTerapeutica: integer("id_accion_terapeutica").notNull(),
  activo: boolean("activo").default(true).notNull(),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const productoPrincipioActivo = pgTable("producto_principio_activo", {
  id: serial("id").primaryKey(),
  idProducto: integer("id_producto").notNull(),
  idPrincipioActivo: integer("id_principio_activo").notNull(),
  concentracion: varchar("concentracion", { length: 100 }),
  activo: boolean("activo").default(true).notNull(),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const productoPreciosSucursal = pgTable("producto_precios_sucursal", {
  id: serial("id").primaryKey(),
  productoId: integer("producto_id").notNull(),
  sucursalId: integer("sucursal_id").notNull(),
  precioVenta: numeric("precio_venta", { precision: 12, scale: 2 }).notNull(),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (t) => [uniqueIndex("producto_precios_sucursal_uq").on(t.productoId, t.sucursalId)]);

// ── Stock, lotes y movimientos ───────────────────────────────────────────────
export const stock = pgTable("stock", {
  id: serial("id").primaryKey(),
  idProducto: integer("id_producto").notNull(),
  stockTotal: integer("stock_total").default(0).notNull(),
  cantidadDisponible: integer("cantidad_disponible").default(0).notNull(),
  sucursalId: integer("sucursal_id").default(1).notNull(),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (t) => [index("stock_producto_suc_idx").on(t.idProducto, t.sucursalId)]);

export const lotesMedicamentos = pgTable("lotes_medicamentos", {
  id: serial("id").primaryKey(),
  idProducto: integer("id_producto").notNull(),
  idCompra: integer("id_compra"),
  numeroLote: varchar("numero_lote", { length: 100 }).notNull(),
  fechaVencimiento: date("fecha_vencimiento").notNull(),
  fechaFabricacion: date("fecha_fabricacion"),
  cantidadRecibida: integer("cantidad_recibida").default(0).notNull(),
  cantidadActual: integer("cantidad_actual").default(0).notNull(),
  costoUnitario: numeric("costo_unitario", { precision: 12, scale: 2 }).default("0"),
  idProveedor: integer("id_proveedor"),
  estado: varchar("estado", { length: 20 }).default("ACTIVO").notNull(), // ACTIVO|PARCIAL|AGOTADO|VENCIDO|DESCARTADO
  observacion: text("observacion"),
  fechaIngreso: timestamp("fecha_ingreso"),
  fechaDescarte: timestamp("fecha_descarte"),
  sucursalId: integer("sucursal_id").default(1).notNull(),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (t) => [
  uniqueIndex("lotes_unique_producto_lote_suc").on(t.idProducto, t.numeroLote, t.sucursalId),
  index("lotes_venc_idx").on(t.fechaVencimiento),
]);

export const stockLote = pgTable("stock_lote", {
  id: serial("id").primaryKey(),
  idLote: integer("id_lote").notNull(),
  cantidadDisponible: integer("cantidad_disponible").default(0).notNull(),
  cantidadReservada: integer("cantidad_reservada").default(0).notNull(),
  cantidadVendida: integer("cantidad_vendida").default(0).notNull(),
  activo: boolean("activo").default(true).notNull(),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const movimientosInventario = pgTable("movimientos_inventario", {
  id: serial("id").primaryKey(),
  tipo: varchar("tipo", { length: 20 }).notNull(), // INGRESO|SALIDA
  subtipo: varchar("subtipo", { length: 50 }),
  motivo: varchar("motivo", { length: 50 }).notNull(),
  tipoDocumento: varchar("tipo_documento", { length: 255 }),
  idProducto: integer("id_producto").notNull(),
  cantidad: integer("cantidad").notNull(),
  stockAnterior: integer("stock_anterior").default(0),
  stockPosterior: integer("stock_posterior").default(0),
  costoUnitario: numeric("costo_unitario", { precision: 12, scale: 2 }),
  documentoReferencia: varchar("documento_referencia", { length: 255 }),
  observacion: text("observacion"),
  idUsuario: integer("id_usuario").notNull(),
  idLote: integer("id_lote"),
  numeroLote: varchar("numero_lote", { length: 100 }),
  fechaVencimientoLote: date("fecha_vencimiento_lote"),
  fechaDocumento: date("fecha_documento"), // la fecha escrita en el documento de ingreso/salida
  sucursalId: integer("sucursal_id").default(1).notNull(),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (t) => [index("mov_prod_idx").on(t.idProducto), index("mov_fecha_idx").on(t.createdAt)]);

export const detalleMovimiento = pgTable("detalle_movimiento", {
  id: serial("id").primaryKey(),
  idMovimiento: integer("id_movimiento").notNull(),
  idProducto: integer("id_producto").notNull(),
  cantidad: integer("cantidad").notNull(),
  numeroLote: varchar("numero_lote", { length: 100 }),
  fechaVencimiento: date("fecha_vencimiento"),
  costoUnitario: numeric("costo_unitario", { precision: 12, scale: 2 }),
  idLote: integer("id_lote"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// ── Traspasos ────────────────────────────────────────────────────────────────
export const traspasos = pgTable("traspasos", {
  id: serial("id").primaryKey(),
  sucursalOrigenId: integer("sucursal_origen_id").notNull(),
  sucursalDestinoId: integer("sucursal_destino_id").notNull(),
  idUsuario: integer("id_usuario").notNull(),
  idUsuarioRecibe: integer("id_usuario_recibe"),
  estado: varchar("estado", { length: 20 }).default("PENDIENTE").notNull(), // PENDIENTE|EN_TRANSITO|RECIBIDO|CANCELADO
  observacion: text("observacion"),
  fechaEnvio: timestamp("fecha_envio"),
  fechaRecepcion: timestamp("fecha_recepcion"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const detalleTraspasos = pgTable("detalle_traspasos", {
  id: serial("id").primaryKey(),
  idTraspaso: integer("id_traspaso").notNull(),
  idProducto: integer("id_producto").notNull(),
  cantidad: integer("cantidad").notNull(),
  idLote: integer("id_lote"),
  numeroLote: varchar("numero_lote", { length: 100 }),
  fechaVencimiento: date("fecha_vencimiento"),
});

// ── Alertas, ABC y reorden ───────────────────────────────────────────────────
export const alertasStockBajo = pgTable("alertas_stock_bajo", {
  id: serial("id").primaryKey(),
  idProducto: integer("id_producto").notNull(),
  stockActual: integer("stock_actual").default(0).notNull(),
  stockMinimo: integer("stock_minimo").default(0).notNull(),
  diferencia: integer("diferencia").default(0),
  estado: varchar("estado", { length: 20 }).default("ACTIVA").notNull(), // ACTIVA|RESUELTA|REVISADA|CRITICA|PROXIMA|VENCIDA
  observacion: text("observacion"),
  fechaAlerta: timestamp("fecha_alerta").defaultNow(),
  fechaResolucion: timestamp("fecha_resolucion"),
  idUsuarioResolucion: integer("id_usuario_resolucion"),
  sucursalId: integer("sucursal_id").default(1).notNull(),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const clasificacionAbc = pgTable("clasificacion_abc", {
  id: serial("id").primaryKey(),
  idProducto: integer("id_producto").notNull().unique(),
  clasificacion: varchar("clasificacion", { length: 1 }).notNull(),
  activo: boolean("activo").notNull().default(true),
  montoTotalVendido: numeric("monto_total_vendido", { precision: 14, scale: 2 }).default("0"),
  cantidadVendida: integer("cantidad_vendida").default(0),
  porcentajeVentas: numeric("porcentaje_ventas", { precision: 8, scale: 4 }).default("0"),
  diasRotacion: integer("dias_rotacion"),
  valorInventario: numeric("valor_inventario", { precision: 14, scale: 2 }).default("0"),
  margenPromedio: numeric("margen_promedio", { precision: 8, scale: 2 }),
  fechaCalculo: date("fecha_calculo"),
  fechaActualizacion: timestamp("fecha_actualizacion"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const sugerenciasReorden = pgTable("sugerencias_reorden", {
  id: serial("id").primaryKey(),
  idProducto: integer("id_producto").notNull(),
  stockActual: integer("stock_actual").default(0).notNull(),
  stockMinimo: integer("stock_minimo").default(0).notNull(),
  stockMaximo: integer("stock_maximo").default(0).notNull(),
  cantidadSugerida: integer("cantidad_sugerida").notNull(),
  costoUnitario: numeric("costo_unitario", { precision: 12, scale: 2 }).default("0").notNull(),
  costoTotalSugerido: numeric("costo_total_sugerido", { precision: 14, scale: 2 }).default("0").notNull(),
  idProveedorPrincipal: integer("id_proveedor_principal"),
  estado: varchar("estado", { length: 20 }).default("PENDIENTE").notNull(), // PENDIENTE|PROCESADA|RECHAZADA
  idOrdenCompra: integer("id_orden_compra"),
  observacion: text("observacion"),
  razonRechazo: text("razon_rechazo"),
  fechaSugerencia: timestamp("fecha_sugerencia").defaultNow(),
  fechaProcesamiento: timestamp("fecha_procesamiento"),
  fechaRechazo: timestamp("fecha_rechazo"),
  sucursalId: integer("sucursal_id").default(1).notNull(),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});
