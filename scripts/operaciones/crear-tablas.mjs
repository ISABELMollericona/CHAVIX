// Crea las tablas de conteo físico y devoluciones a proveedor. Solo añade: se puede ejecutar varias veces.
//   node --env-file=.env scripts/operaciones/crear-tablas.mjs
import { neon } from "@neondatabase/serverless";

const sql = neon(process.env.DATABASE_URL);
const sentencias = [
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
];
for (const s of sentencias) await sql.query(s);
console.log("Tablas listas.");
