// Copia datos de MySQL (origen Laravel) a Neon (Postgres). Uso:
//   node --env-file=.env.local scripts/migrar-datos.mjs [--solo=tabla1,tabla2] [--vaciar] [--simular]
// Requiere: MYSQL_URL (mysql://user:pass@host:3306/db) y DATABASE_URL (Neon).
// Copia solo tablas y columnas que existan en ambos lados (primero ejecuta `npx drizzle-kit push`).
import mysql from "mysql2/promise";
import { Pool } from "@neondatabase/serverless";

const args = process.argv.slice(2);
const solo = (args.find((a) => a.startsWith("--solo=")) || "").slice(7).split(",").filter(Boolean);
const vaciar = args.includes("--vaciar");
const simular = args.includes("--simular");
if (!process.env.MYSQL_URL || !process.env.DATABASE_URL) {
  console.error("Faltan MYSQL_URL o DATABASE_URL");
  process.exit(1);
}

const my = await mysql.createConnection({ uri: process.env.MYSQL_URL, dateStrings: true });
const pg = new Pool({ connectionString: process.env.DATABASE_URL });

const { rows: pgCols } = await pg.query(
  `select table_name, column_name, data_type from information_schema.columns where table_schema='public'`,
);
const pgMap = {};
for (const c of pgCols) (pgMap[c.table_name] ??= {})[c.column_name] = c.data_type;
const [mTables] = await my.query("show tables");
const origen = mTables.map((r) => Object.values(r)[0]);
const tablas = origen.filter((t) => pgMap[t] && (!solo.length || solo.includes(t)) && t !== "migrations");

function convertir(v, tipo) {
  if (v === null || v === undefined) return null;
  if (tipo === "boolean") return v === true || v === 1 || v === "1";
  if (tipo.startsWith("timestamp") || tipo === "date") {
    if (typeof v === "string" && /^0000-00-00/.test(v)) return null;
    // MySQL guarda hora de La Paz (UTC-4); la web lee los timestamp como UTC.
    if (tipo.startsWith("timestamp") && typeof v === "string") return new Date(v.replace(" ", "T") + "-04:00").toISOString().slice(0, 23).replace("T", " ");
    return v;
  }
  if (tipo === "json" || tipo === "jsonb") {
    if (typeof v === "object") return JSON.stringify(v);
    try { JSON.parse(v); return v; } catch { return JSON.stringify(v); }
  }
  if (Buffer.isBuffer(v)) return v.toString("utf8");
  return v;
}

// Neon no permite session_replication_role: se ordenan las tablas por dependencias de FK (padres primero).
const { rows: fks } = await pg.query(`
  select tc.table_name t, ccu.table_name ref from information_schema.table_constraints tc
  join information_schema.constraint_column_usage ccu on ccu.constraint_name = tc.constraint_name and ccu.table_schema = tc.table_schema
  where tc.constraint_type = 'FOREIGN KEY' and tc.table_schema = 'public' and tc.table_name <> ccu.table_name`);
const deps = {};
for (const f of fks) (deps[f.t] ??= new Set()).add(f.ref);
const orden = [], visto = new Set();
const visitar = (t) => { if (visto.has(t)) return; visto.add(t); for (const d of deps[t] ?? []) if (tablas.includes(d)) visitar(d); orden.push(t); };
tablas.slice().forEach(visitar);
tablas.length = 0; tablas.push(...orden);

const resumen = [];
const cli = await pg.connect();
try {
  for (const t of tablas) {
    const [cols] = await my.query(`show columns from \`${t}\``);
    const comunes = cols.map((c) => c.Field).filter((c) => pgMap[t][c]);
    if (!comunes.length) continue;
    const [[{ n }]] = await my.query(`select count(*) n from \`${t}\``);
    if (simular) { resumen.push({ tabla: t, filas: Number(n), columnas: comunes.length }); continue; }
    if (vaciar) await cli.query(`truncate table "${t}" restart identity cascade`);
    const lista = comunes.map((c) => `"${c}"`).join(",");
    let copiadas = 0;
    for (let off = 0; off < n; off += 500) {
      const [rows] = await my.query(
        `select ${comunes.map((c) => `\`${c}\``).join(",")} from \`${t}\` limit 500 offset ${off}`,
      );
      if (!rows.length) break;
      const vals = [], ph = [];
      rows.forEach((r, i) => {
        ph.push("(" + comunes.map((_, j) => `$${i * comunes.length + j + 1}`).join(",") + ")");
        comunes.forEach((c) => vals.push(convertir(r[c], pgMap[t][c])));
      });
      try { await cli.query(`insert into "${t}" (${lista}) values ${ph.join(",")} on conflict do nothing`, vals); } catch (e) { console.log(`  ! ${t}: ${e.message}`); resumen.push({ tabla: t, filas: Number(n), copiadas, error: e.message.slice(0, 80) }); copiadas = -1; break; }
      copiadas += rows.length;
    }
    if (copiadas < 0) continue;
    if (pgMap[t].id) {
      await cli
        .query(`select setval(pg_get_serial_sequence('"${t}"','id'), greatest(coalesce((select max(id) from "${t}"),0),1))`)
        .catch(() => {});
    }
    resumen.push({ tabla: t, filas: Number(n), copiadas });
    console.log(`${t}: ${copiadas}/${n}`);
  }
} finally {
  await cli.query("set session_replication_role = default").catch(() => {});
  cli.release();
  await pg.end();
  await my.end();
}
console.table(resumen);
console.log("Tablas de MySQL sin equivalente en Neon:", origen.filter((t) => !pgMap[t]).join(", ") || "ninguna");
