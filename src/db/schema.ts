import { pgTable, serial, integer, varchar, text, timestamp, jsonb, boolean, smallint } from "drizzle-orm/pg-core";

// Núcleo compartido. Cada módulo añade sus tablas en src/db/schema/<modulo>.ts y las re-exporta aquí.
export const auditoriaSistema = pgTable("auditoria_sistema", {
  id: serial("id").primaryKey(),
  idUsuario: integer("id_usuario"),
  modulo: varchar("modulo", { length: 100 }),
  tabla: varchar("tabla", { length: 100 }),
  registroId: varchar("registro_id", { length: 64 }),
  accion: varchar("accion", { length: 50 }).notNull(),
  valoresAnteriores: jsonb("valores_anteriores"),
  valoresNuevos: jsonb("valores_nuevos"),
  ipAddress: varchar("ip_address", { length: 64 }),
  userAgent: text("user_agent"),
  fechaAccion: timestamp("fecha_accion").defaultNow().notNull(),
  archivado: smallint("archivado").default(0).notNull(), // 1 = archivado (no se borra)
});

// Módulo 1: Núcleo (roles, usuarios, permisos, módulos, sucursales, configuraciones)
export * from "./schema/nucleo";

// Módulo 2: Catálogos e inventario
export * from "./schema/inventario";

export * from "./schema/siat";

// Módulo 4: Ventas, clientes, cotizaciones, devoluciones, caja
export * from "./schema/ventas";

// Módulo 6: Finanzas y contabilidad
export * from "./schema/finanzas";

// Módulo 3: Compras y proveedores
export * from "./schema/compras";

// Piezas comunes (column-resize, acceso avanzado)
export * from "./schema/comunes";

// API móvil (tokens, límites, dispositivos)
export * from "./schema/movil";

// Usuarios en línea y qué están haciendo
export * from "./schema/presencia";

// Conteo físico y devoluciones a proveedor
export * from "./schema/operaciones";
