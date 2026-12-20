// Siembra el Núcleo: módulos y permisos (desde el catálogo), rol Administrador (es_admin) y un usuario administrador.
// Uso:  node --env-file=.env.local scripts/nucleo/seed.mjs
// Variables opcionales: SEED_ADMIN_EMAIL, SEED_ADMIN_PASSWORD (si no se define, se genera y se imprime una vez).
// Antes: npx drizzle-kit push   (crea las tablas en Neon)
import { neon } from "@neondatabase/serverless";
import bcrypt from "bcryptjs";
import fs from "fs";
import crypto from "crypto";

const sql = neon(process.env.DATABASE_URL);
const cat = JSON.parse(fs.readFileSync("src/lib/nucleo/permisos-catalogo.json", "utf8"));

const iconos = { inicio: "fa-home", usuariosyroles: "fa-users-cog", configuraciones: "fa-cog", sucursales: "fa-store" };
let orden = 0;
for (const [clave, c] of Object.entries(cat.categorias)) {
  for (const slug of c.modulos) {
    const def = cat.modulos[slug];
    if (!def) continue;
    orden++;
    const [m] = await sql.query(
      `insert into modulos (nombre, slug, icono, grupo, orden, estado) values ($1,$2,$3,$4,$5,1)
       on conflict (slug) do update set nombre = excluded.nombre returning id`,
      [def.nombre, slug, iconos[slug] ?? "fa-cube", c.nombre, orden],
    );
    for (const accion of Object.keys(def.acciones)) {
      await sql.query(`insert into permisos (id_modulo, accion, estado) values ($1,$2,1) on conflict (id_modulo, accion) do nothing`, [m.id, accion]);
    }
  }
}

let [rol] = await sql.query(`select id from roles where es_admin = true limit 1`);
if (!rol) [rol] = await sql.query(`insert into roles (nombre, descripcion, estado, es_admin) values ('Administrador','Acceso total a todos los módulos del sistema',1,true) returning id`);
await sql.query(`insert into rol_permiso (id_rol, id_permiso) select $1, id from permisos on conflict do nothing`, [rol.id]);

const email = process.env.SEED_ADMIN_EMAIL || "admin@chavix.local";
const [existe] = await sql.query(`select id from usuarios where email = $1`, [email]);
if (!existe) {
  const pass = process.env.SEED_ADMIN_PASSWORD || crypto.randomBytes(9).toString("base64url");
  await sql.query(
    `insert into usuarios (nombre, email, username, password, id_rol, estado) values ('Administrador',$1,'admin',$2,$3,1)`,
    [email, await bcrypt.hash(pass, 10), rol.id],
  );
  console.log(`Usuario administrador creado: ${email}${process.env.SEED_ADMIN_PASSWORD ? "" : "  contraseña: " + pass}`);
} else console.log("El usuario administrador ya existe.");
console.log("Seed del Núcleo completo.");
