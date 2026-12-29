// Migraciones de la base de datos. Se aplican desde la pantalla "Guía del programador".
//
// Para crear una nueva, agrega un bloque AL FINAL de la lista:
//   { id: "0003_lo_que_hace", nombre: "Explicación corta", sentencias: [`ALTER TABLE ... ADD COLUMN IF NOT EXISTS ...`] },
//
// Reglas: una sola orden SQL por texto; nunca cambies ni borres una migración ya publicada
// (crea otra); no se admiten DROP, TRUNCATE ni DELETE.

export type Migracion = { id: string; nombre: string; sentencias: string[] };

export const MIGRACIONES: Migracion[] = [
  {
    id: "0001_usuarios_en_linea",
    nombre: "Tabla de usuarios en línea",
    sentencias: [
      `CREATE TABLE IF NOT EXISTS presencia_usuarios (
        id_usuario integer NOT NULL, equipo varchar(64) NOT NULL, origen varchar(10) NOT NULL DEFAULT 'web',
        pestana varchar(40), ruta varchar(200), pantalla varchar(120), detalle varchar(160),
        oculto boolean NOT NULL DEFAULT false, visto timestamptz NOT NULL DEFAULT now(),
        interaccion timestamptz NOT NULL DEFAULT now(), ip varchar(64), user_agent varchar(255),
        CONSTRAINT presencia_usuarios_id_usuario_equipo_pk PRIMARY KEY (id_usuario, equipo))`,
      `CREATE INDEX IF NOT EXISTS presencia_visto_idx ON presencia_usuarios (visto)`,
    ],
  },
  {
    id: "0002_conteo_y_devoluciones_proveedor",
    nombre: "Tablas de conteo físico y devoluciones a proveedor",
    sentencias: [
      `CREATE TABLE IF NOT EXISTS conteos_inventario (id serial PRIMARY KEY, sucursal_id integer NOT NULL DEFAULT 1, id_usuario integer NOT NULL,
        id_usuario_cierre integer, estado varchar(20) NOT NULL DEFAULT 'ABIERTO', observacion text, created_at timestamp NOT NULL DEFAULT now(), cerrado_at timestamp)`,
      `CREATE TABLE IF NOT EXISTS conteo_detalles (id serial PRIMARY KEY, id_conteo integer NOT NULL, id_producto integer NOT NULL, id_lote integer,
        sistema integer NOT NULL, contado integer NOT NULL, updated_at timestamp NOT NULL DEFAULT now())`,
      `CREATE INDEX IF NOT EXISTS conteo_detalles_conteo_idx ON conteo_detalles (id_conteo)`,
      `CREATE UNIQUE INDEX IF NOT EXISTS conteo_detalles_uq ON conteo_detalles (id_conteo, id_producto, (COALESCE(id_lote, 0)))`,
      `CREATE TABLE IF NOT EXISTS devoluciones_proveedor (id serial PRIMARY KEY, id_proveedor integer NOT NULL, sucursal_id integer NOT NULL DEFAULT 1,
        id_usuario integer NOT NULL, motivo varchar(30) NOT NULL, estado varchar(20) NOT NULL DEFAULT 'PENDIENTE', total numeric(14,2) NOT NULL DEFAULT 0,
        observacion text, resolucion text, created_at timestamp NOT NULL DEFAULT now(), resuelto_at timestamp)`,
      `CREATE TABLE IF NOT EXISTS devolucion_proveedor_detalles (id serial PRIMARY KEY, id_devolucion integer NOT NULL, id_producto integer NOT NULL,
        id_lote integer NOT NULL, numero_lote varchar(100), cantidad integer NOT NULL, costo numeric(12,2) NOT NULL DEFAULT 0)`,
      `CREATE INDEX IF NOT EXISTS dev_prov_det_idx ON devolucion_proveedor_detalles (id_devolucion)`,
    ],
  },
  {
    id: "0003_envios_repetidos",
    nombre: "Marcas para no guardar dos veces el mismo envío",
    sentencias: [
      `CREATE TABLE IF NOT EXISTS envios_unicos (id varchar(80) PRIMARY KEY, hecho boolean NOT NULL DEFAULT false, creado timestamptz NOT NULL DEFAULT now())`,
    ],
  },
  {
    id: "0004_como_se_devuelve_el_dinero",
    nombre: "Cómo se devuelve el dinero en las notas de crédito",
    sentencias: [`ALTER TABLE notas_credito_debito ADD COLUMN IF NOT EXISTS metodo_devolucion varchar(10)`],
  },
];

/** Devuelve el motivo por el que una migración no se puede aplicar, o null. */
export function rechazo(m: Migracion): string | null {
  for (const s of m.sentencias) {
    // "ON DELETE RESTRICT / NO ACTION / SET NULL" en una llave foránea no borra nada.
    const texto = s.replace(/\bON\s+DELETE\s+(RESTRICT|NO\s+ACTION|SET\s+NULL)\b/gi, "");
    const mala = texto.match(/\b(DROP|TRUNCATE|DELETE)\b/i);
    if (mala) return `contiene ${mala[1].toUpperCase()}, que borra información`;
  }
  return null;
}
