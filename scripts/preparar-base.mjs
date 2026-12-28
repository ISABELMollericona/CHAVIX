// Prepara la base de datos sola. Se ejecuta antes de compilar (npm run build):
//  1. base vacía: crea todas las tablas;
//  2. sin usuarios: carga módulos, permisos, rol Administrador y plan de cuentas;
//  3. aplica las migraciones pendientes.
// Nunca borra datos. Solo actúa al publicar en producción (Vercel) o con PREPARAR_BASE=1.
import { readFileSync } from "node:fs";
import { neon } from "@neondatabase/serverless";
import ts from "typescript";
import { CUENTAS } from "../src/db/base/plan-cuentas.mjs";

const raiz = new URL("../", import.meta.url);
const leer = (r) => readFileSync(new URL(r, raiz), "utf8");

async function preparar() {
  if (process.env.VERCEL_ENV !== "production" && process.env.PREPARAR_BASE !== "1") {
    return console.log("Base de datos: no se toca (solo al publicar en producción).");
  }
  if (!process.env.DATABASE_URL) throw new Error("Falta DATABASE_URL: conecta la base de Neon en Vercel.");
  const sql = neon(process.env.DATABASE_URL);
  const existe = async (t) => (await sql.query(`SELECT to_regclass($1) IS NOT NULL AS hay`, [t]))[0].hay;

  if (!(await existe("usuarios"))) {
    const ordenes = leer("src/db/base/base.sql").split(/;\s*\r?\n/).map((s) => s.replace(/--> statement-breakpoint/g, "").trim()).filter(Boolean);
    await sql.transaction(ordenes.map((s) => sql.query(s)));
    console.log("Base vacía: tablas creadas.");
  }

  const [{ n }] = await sql.query(`SELECT count(*)::int AS n FROM usuarios`);
  if (n === 0) await datosIniciales(sql);

  // Las migraciones están en TypeScript: se traducen aquí para no depender de la versión de Node.
  const js = ts.transpileModule(leer("src/migraciones/index.ts"), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
  const { MIGRACIONES, rechazo } = await import(`data:text/javascript;base64,${Buffer.from(js).toString("base64")}`);
  await sql.query(`CREATE TABLE IF NOT EXISTS programador_migraciones (id text PRIMARY KEY, nombre text NOT NULL, usuario text, aplicada_en timestamptz NOT NULL DEFAULT now())`);
  const hechas = new Set((await sql.query(`SELECT id FROM programador_migraciones`)).map((f) => f.id));
  for (const m of MIGRACIONES.filter((x) => !hechas.has(x.id))) {
    const motivo = rechazo(m);
    if (motivo) throw new Error(`La migración ${m.id} ${motivo}.`);
    await sql.transaction([
      sql.query(`INSERT INTO programador_migraciones (id, nombre, usuario) VALUES ($1, $2, 'al publicar')`, [m.id, m.nombre]),
      ...m.sentencias.map((s) => sql.query(s)),
    ]);
    console.log(`Migración aplicada: ${m.id}`);
  }
  console.log("Base de datos lista.");
}

async function datosIniciales(sql) {
  const cat = JSON.parse(leer("src/lib/nucleo/permisos-catalogo.json"));
  const iconos = { inicio: "fa-home", usuariosyroles: "fa-users-cog", configuraciones: "fa-cog", sucursales: "fa-store" };
  let orden = 0;
  for (const c of Object.values(cat.categorias)) {
    for (const slug of c.modulos) {
      const def = cat.modulos[slug];
      if (!def) continue;
      const [m] = await sql.query(
        `INSERT INTO modulos (nombre, slug, icono, grupo, orden, estado) VALUES ($1,$2,$3,$4,$5,1)
         ON CONFLICT (slug) DO UPDATE SET slug = EXCLUDED.slug RETURNING id`,
        [def.nombre, slug, iconos[slug] ?? "fa-cube", c.nombre, ++orden]);
      for (const accion of Object.keys(def.acciones)) {
        await sql.query(`INSERT INTO permisos (id_modulo, accion, estado) VALUES ($1,$2,1) ON CONFLICT (id_modulo, accion) DO NOTHING`, [m.id, accion]);
      }
    }
  }
  let [rol] = await sql.query(`SELECT id FROM roles WHERE es_admin = true LIMIT 1`);
  if (!rol) [rol] = await sql.query(`INSERT INTO roles (nombre, descripcion, estado, es_admin) VALUES ('Administrador','Acceso total a todos los módulos del sistema',1,true) RETURNING id`);
  await sql.query(`INSERT INTO rol_permiso (id_rol, id_permiso) SELECT $1, id FROM permisos ON CONFLICT DO NOTHING`, [rol.id]);

  const ids = new Map();
  for (const [codigo, nombre, tipo, naturaleza, nivel, padre, detalle] of CUENTAS) {
    const [c] = await sql.query(
      `INSERT INTO plan_cuentas (codigo, nombre, tipo, naturaleza, nivel, id_padre, es_detalle, estado)
       VALUES ($1,$2,$3,$4,$5,$6,$7,'ACTIVO') ON CONFLICT (codigo) DO UPDATE SET codigo = EXCLUDED.codigo RETURNING id`,
      [codigo, nombre, tipo, naturaleza, nivel, padre ? ids.get(padre) ?? null : null, detalle]);
    ids.set(codigo, c.id);
  }
  console.log("Datos iniciales cargados.");
}

preparar().catch((e) => {
  console.error("No se pudo preparar la base:", String(e?.message ?? e).replace(/postgres(ql)?:\/\/\S+/gi, "[conexión oculta]"));
  process.exit(1);
});
