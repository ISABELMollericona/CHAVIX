import { pgTable, serial, integer, varchar, timestamp, boolean, uniqueIndex, index } from "drizzle-orm/pg-core";

/**
 * API móvil. Sustituye al Cache de Laravel (tokens, límites de intentos, desbloqueos) y define
 * `dispositivos_moviles` (licencia por dispositivo). Origen: MovilApiController, LicenciaMovil, TokenMovil.
 */

/** Token Bearer: se guarda sha256(token) -> usuario, con vencimiento (30 días). */
export const movilTokens = pgTable("movil_tokens", {
  hash: varchar("hash", { length: 64 }).primaryKey(),
  idUsuario: integer("id_usuario").notNull(),
  expira: timestamp("expira").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
}, (t) => [index("movil_tokens_usuario_idx").on(t.idUsuario)]);

/** Contadores con ventana (RateLimiter) y banderas con vencimiento (desbloqueo SIAT). */
export const movilLimites = pgTable("movil_limites", {
  clave: varchar("clave", { length: 200 }).primaryKey(),
  n: integer("n").default(0).notNull(),
  expira: timestamp("expira").notNull(),
});

export const dispositivosMoviles = pgTable("dispositivos_moviles", {
  id: serial("id").primaryKey(),
  huella: varchar("huella", { length: 64 }).notNull(),
  codigo: varchar("codigo", { length: 20 }),
  nombre: varchar("nombre", { length: 120 }),
  plataforma: varchar("plataforma", { length: 80 }),
  userAgent: varchar("user_agent", { length: 255 }),
  ip: varchar("ip", { length: 45 }),
  estado: varchar("estado", { length: 20 }).default("PENDIENTE").notNull(), // PENDIENTE|ACTIVO|BLOQUEADO
  licenciaOk: boolean("licencia_ok").default(true).notNull(),
  licenciaMsg: varchar("licencia_msg", { length: 255 }),
  ultimoUsuario: varchar("ultimo_usuario", { length: 120 }),
  activadoEn: timestamp("activado_en"),
  ultimoAcceso: timestamp("ultimo_acceso"),
  ultimaValidacion: timestamp("ultima_validacion"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (t) => [uniqueIndex("dispositivos_moviles_huella_uq").on(t.huella)]);

