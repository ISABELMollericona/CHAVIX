import {
  pgTable, serial, integer, smallint, varchar, text, timestamp, boolean, primaryKey, uniqueIndex, index,
} from "drizzle-orm/pg-core";

// ── Módulo Núcleo: usuarios, roles, permisos, módulos, sucursales, configuraciones ──
// Origen: migraciones Laravel de users/roles/permisos/modulos/sucursales/configuraciones.
// (auditoria_sistema vive en src/db/schema.ts, compartida por todos los módulos.)

export const roles = pgTable("roles", {
  id: serial("id").primaryKey(),
  nombre: varchar("nombre", { length: 100 }).notNull(),
  descripcion: varchar("descripcion", { length: 255 }),
  estado: smallint("estado").default(1).notNull(),
  esAdmin: boolean("es_admin").default(false).notNull(),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const sucursales = pgTable("sucursales", {
  id: serial("id").primaryKey(),
  nombre: varchar("nombre", { length: 100 }).notNull(),
  tipo: varchar("tipo", { length: 10 }).default("SUCURSAL").notNull(), // SUCURSAL | ALMACEN
  codigoSin: integer("codigo_sin"),
  direccion: varchar("direccion", { length: 200 }),
  telefono: varchar("telefono", { length: 30 }),
  municipio: varchar("municipio", { length: 100 }),
  estado: smallint("estado").default(1).notNull(),
});

export const usuarios = pgTable("usuarios", {
  id: serial("id").primaryKey(),
  nombre: varchar("nombre", { length: 100 }).notNull(),
  apellidos: varchar("apellidos", { length: 100 }),
  ci: varchar("ci", { length: 20 }),
  username: varchar("username", { length: 80 }),
  email: varchar("email", { length: 100 }).notNull(),
  telefono: varchar("telefono", { length: 20 }),
  password: varchar("password", { length: 255 }).notNull(),
  idRol: integer("id_rol").references(() => roles.id),
  imagen: varchar("imagen", { length: 255 }),
  estado: smallint("estado").default(1).notNull(),
  rememberToken: varchar("remember_token", { length: 100 }),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (t) => [uniqueIndex("usuarios_email_uq").on(t.email)]);

export const modulos = pgTable("modulos", {
  id: serial("id").primaryKey(),
  nombre: varchar("nombre", { length: 80 }).notNull(),
  slug: varchar("slug", { length: 80 }).notNull(),
  icono: varchar("icono", { length: 50 }),
  grupo: varchar("grupo", { length: 50 }),
  orden: integer("orden").default(0).notNull(),
  estado: smallint("estado").default(1).notNull(),
}, (t) => [uniqueIndex("modulos_slug_uq").on(t.slug)]);

export const permisos = pgTable("permisos", {
  id: serial("id").primaryKey(),
  idModulo: integer("id_modulo").notNull().references(() => modulos.id, { onDelete: "cascade" }),
  accion: varchar("accion", { length: 30 }).notNull(),
  estado: smallint("estado").default(1).notNull(),
}, (t) => [uniqueIndex("permisos_modulo_accion_uq").on(t.idModulo, t.accion)]);

export const rolPermiso = pgTable("rol_permiso", {
  idRol: integer("id_rol").notNull().references(() => roles.id, { onDelete: "cascade" }),
  idPermiso: integer("id_permiso").notNull().references(() => permisos.id, { onDelete: "cascade" }),
  activo: smallint("activo").default(1).notNull(), // 0 = permiso retirado (no se borra la fila)
}, (t) => [primaryKey({ columns: [t.idRol, t.idPermiso] })]);

export const sucursalUsuario = pgTable("sucursal_usuario", {
  usuarioId: integer("usuario_id").notNull().references(() => usuarios.id, { onDelete: "cascade" }),
  sucursalId: integer("sucursal_id").notNull().references(() => sucursales.id, { onDelete: "cascade" }),
  activo: boolean("activo").default(true).notNull(), // false = usuario quitado de la sucursal
  predeterminada: boolean("predeterminada").default(false).notNull(), // sucursal que se abre al usuario si no eligió otra
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (t) => [primaryKey({ columns: [t.usuarioId, t.sucursalId] }), index("sucursal_usuario_suc_idx").on(t.sucursalId)]);

export const configuraciones = pgTable("configuraciones", {
  id: serial("id").primaryKey(),
  clave: varchar("clave", { length: 100 }).notNull(),
  valor: text("valor"),
  tipo: varchar("tipo", { length: 30 }).default("texto").notNull(),
  grupo: varchar("grupo", { length: 50 }).default("general").notNull(),
  descripcion: varchar("descripcion", { length: 500 }),
  activo: boolean("activo").default(true).notNull(), // false = inactivada (nunca se borra)
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (t) => [uniqueIndex("configuraciones_clave_uq").on(t.clave)]);
