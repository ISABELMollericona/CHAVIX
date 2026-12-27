// Crea la tabla de usuarios en línea (solo agrega; se puede ejecutar más de una vez).
// Uso: node --env-file=.env scripts/nucleo/crear-presencia.mjs
import { neon } from "@neondatabase/serverless";

const sql = neon(process.env.DATABASE_URL);
await sql`CREATE TABLE IF NOT EXISTS presencia_usuarios (
  id_usuario integer NOT NULL,
  equipo varchar(64) NOT NULL,
  origen varchar(10) NOT NULL DEFAULT 'web',
  pestana varchar(40),
  ruta varchar(200),
  pantalla varchar(120),
  detalle varchar(160),
  oculto boolean NOT NULL DEFAULT false,
  visto timestamptz NOT NULL DEFAULT now(),
  interaccion timestamptz NOT NULL DEFAULT now(),
  ip varchar(64),
  user_agent varchar(255),
  CONSTRAINT presencia_usuarios_id_usuario_equipo_pk PRIMARY KEY (id_usuario, equipo)
)`;
await sql`CREATE INDEX IF NOT EXISTS presencia_visto_idx ON presencia_usuarios (visto)`;
console.log("Tabla presencia_usuarios lista.");
