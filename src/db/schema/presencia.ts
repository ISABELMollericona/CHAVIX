import { pgTable, integer, varchar, boolean, timestamp, primaryKey, index } from "drizzle-orm/pg-core";

/** Usuarios en línea: una fila por usuario y equipo, que se sobrescribe en cada latido. Se crea con scripts/nucleo/crear-presencia.mjs */
export const presenciaUsuarios = pgTable("presencia_usuarios", {
  idUsuario: integer("id_usuario").notNull(),
  equipo: varchar("equipo", { length: 64 }).notNull(),
  origen: varchar("origen", { length: 10 }).default("web").notNull(), // web|movil
  pestana: varchar("pestana", { length: 40 }),
  ruta: varchar("ruta", { length: 200 }),
  pantalla: varchar("pantalla", { length: 120 }),
  detalle: varchar("detalle", { length: 160 }),
  oculto: boolean("oculto").default(false).notNull(),
  visto: timestamp("visto", { withTimezone: true }).defaultNow().notNull(),
  interaccion: timestamp("interaccion", { withTimezone: true }).defaultNow().notNull(),
  ip: varchar("ip", { length: 64 }),
  userAgent: varchar("user_agent", { length: 255 }),
}, (t) => [primaryKey({ columns: [t.idUsuario, t.equipo] }), index("presencia_visto_idx").on(t.visto)]);
