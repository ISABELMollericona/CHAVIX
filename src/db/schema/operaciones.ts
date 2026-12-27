import { pgTable, serial, integer, varchar, text, timestamp, numeric, index } from "drizzle-orm/pg-core";

// Conteo físico de inventario y devoluciones a proveedor.
// Las tablas se crean con scripts/operaciones/crear-tablas.mjs (solo añade, no toca las existentes).

export const conteos = pgTable("conteos_inventario", {
  id: serial("id").primaryKey(),
  sucursalId: integer("sucursal_id").default(1).notNull(),
  idUsuario: integer("id_usuario").notNull(),
  idUsuarioCierre: integer("id_usuario_cierre"),
  estado: varchar("estado", { length: 20 }).default("ABIERTO").notNull(), // ABIERTO|APLICADO|ANULADO
  observacion: text("observacion"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  cerradoAt: timestamp("cerrado_at"),
});

export const conteoDetalles = pgTable("conteo_detalles", {
  id: serial("id").primaryKey(),
  idConteo: integer("id_conteo").notNull(),
  idProducto: integer("id_producto").notNull(),
  idLote: integer("id_lote"), // null = stock sin lote
  sistema: integer("sistema").notNull(), // lo que decía el sistema cuando se contó
  contado: integer("contado").notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (t) => [index("conteo_detalles_conteo_idx").on(t.idConteo)]);

export const devolucionesProveedor = pgTable("devoluciones_proveedor", {
  id: serial("id").primaryKey(),
  idProveedor: integer("id_proveedor").notNull(),
  sucursalId: integer("sucursal_id").default(1).notNull(),
  idUsuario: integer("id_usuario").notNull(),
  motivo: varchar("motivo", { length: 30 }).notNull(), // VENCIDO|POR_VENCER|DANADO|ERROR_ENVIO|OTRO
  estado: varchar("estado", { length: 20 }).default("PENDIENTE").notNull(), // PENDIENTE|REPUESTO|NOTA_CREDITO|RECHAZADA
  total: numeric("total", { precision: 14, scale: 2 }).default("0").notNull(),
  observacion: text("observacion"),
  resolucion: text("resolucion"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  resueltoAt: timestamp("resuelto_at"),
});

export const devolucionProveedorDetalles = pgTable("devolucion_proveedor_detalles", {
  id: serial("id").primaryKey(),
  idDevolucion: integer("id_devolucion").notNull(),
  idProducto: integer("id_producto").notNull(),
  idLote: integer("id_lote").notNull(),
  numeroLote: varchar("numero_lote", { length: 100 }),
  cantidad: integer("cantidad").notNull(),
  costo: numeric("costo", { precision: 12, scale: 2 }).default("0").notNull(),
}, (t) => [index("dev_prov_det_idx").on(t.idDevolucion)]);
