import { pgTable, serial, integer, varchar, timestamp, uniqueIndex } from "drizzle-orm/pg-core";

// Piezas comunes. column_resizes: en Laravel vivía en un SQLite local por dispositivo; aquí se guarda por usuario.
export const columnResizes = pgTable("column_resizes", {
  id: serial("id").primaryKey(),
  idUsuario: integer("id_usuario").notNull(),
  tablaKey: varchar("tabla_key", { length: 100 }).notNull(),
  columnaTitulo: varchar("columna_titulo", { length: 200 }).notNull(),
  ancho: integer("ancho").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (t) => [uniqueIndex("column_resizes_uq").on(t.idUsuario, t.tablaKey, t.columnaTitulo)]);

// Estado del "acceso avanzado" (en Laravel vivía en la sesión; en serverless va en BD, una fila por usuario).
export const accesoAvanzado = pgTable("acceso_avanzado", {
  idUsuario: integer("id_usuario").primaryKey(),
  hash: varchar("hash", { length: 128 }),
  sal: varchar("sal", { length: 32 }),
  vence: integer("vence"),            // epoch s del código pendiente
  intentos: integer("intentos").default(0).notNull(),
  envios: varchar("envios", { length: 400 }).default("").notNull(), // epochs separados por coma
  hasta: integer("hasta"),            // epoch s fin del acceso
  ua: varchar("ua", { length: 32 }),
});
