// Convierte las vistas Blade del módulo Núcleo en módulos TS con {head, content, scripts}.
// Uso: node scripts/nucleo/convert-views.mjs   (requiere el proyecto Laravel de origen)
import fs from "fs";
import path from "path";

const SRC = process.env.CHAVIX_SRC ?? "C:/Users/MOLLERICONA/Downloads/CHAVIX/sistemfacturation/resources/views";
const OUT = "src/legacy/nucleo";
const read = (p) => fs.readFileSync(path.join(SRC, p + ".blade.php"), "utf8");

const FLAG = {
  "$suEditar": "suEditar", "$suAdmin": "suAdmin",
  "\\App\\Support\\Sucursales::habilitado()": "multi",
  "session('error')": "error", "session('register') === 'complete'": "never",
};

function limpiar(t) {
  t = t.replace(/\{\{--[\s\S]*?--\}\}/g, "");
  // partials
  t = t.replace(/@include\('([^']+)'\)/g, (_, n) => {
    if (n === "administracion.partials.acceso_avanzado") return '<script src="/js/chavix-acceso-avanzado.js"></script>';
    if (n === "administracion.partials.siat_numeracion" || n === "administracion.partials.siat_servicios") return `<!-- ${n}: módulo SIAT -->`; // Servicios SIAT: <div id="cfgSiatServicios"> (ajuste manual en configuraciones.ts)
    return limpiar(read(n.replace(/\./g, "/")));
  });
  t = t.replace(/@php[\s\S]*?@endphp/g, "");
  t = t.replace(/@json\(\$suEditar\)/g, "!!window.CHX_FLAGS.suEditar").replace(/@json\(\$suAdmin\)/g, "!!window.CHX_FLAGS.suAdmin");
  t = t.replace(/@csrf/g, "");
  t = t.replace(/@if\s*\(((?:[^()]|\((?:[^()]|\([^()]*\))*\))*)\)/g, (_, e) => {
    const k = FLAG[e.trim()];
    if (!k) throw new Error("@if sin mapear: " + e);
    return `<!--IF:${k}-->`;
  });
  t = t.replace(/@else\b/g, "<!--ELSE-->").replace(/@endif\b/g, "<!--ENDIF-->");
  t = t.replace(/\{\{\s*asset\('([^']+)'\)\s*\}\}(\?v=\{\{[^}]*\}\})?/g, "/$1");
  t = t.replace(/\{\{\s*route\('login\.post'\)\s*\}\}/g, "/api/auth/login");
  t = t.replace(/\{\{\s*route\('logout'\)\s*\}\}/g, "/api/auth/logout");
  t = t.replace(/\{\{\s*csrf_token\(\)\s*\}\}/g, "");
  t = t.replace(/\{\{\s*date\('Y'\)\s*\}\}/g, String(new Date().getFullYear()));
  t = t.replace(/\{\{\s*session\('error'\)\s*\}\}/g, "__ERROR__");
  t = t.replace(/\{\{\s*Auth::user\(\) \? Auth::user\(\)->nombre : 'Usuario'\s*\}\}/g, "__USER_NAME__");
  t = t.replace(/\{\{\s*session\('_nombre', ' Principal'\)\s*\}\}/g, " Principal");
  return t;
}

function seccion(t, nombre) {
  const m = t.match(new RegExp(`@section\\('${nombre}'\\)([\\s\\S]*?)@endsection`));
  return m ? m[1] : "";
}

function extraer(blade, { standalone = false } = {}) {
  let t = limpiar(blade);
  let head, content, scripts;
  if (standalone) {
    head = [...t.match(/<head>([\s\S]*?)<\/head>/)[1].matchAll(/<style[\s\S]*?<\/style>/g)].map((m) => m[0]).join("\n");
    content = t.match(/<body[^>]*>([\s\S]*)<\/body>/)[1]; scripts = "";
  }
  else {
    head = seccion(t, "head"); content = seccion(t, "content"); scripts = seccion(t, "scripts");
  }
  // los <script> dentro de content se mueven a scripts (se ejecutan en orden tras montar el HTML)
  const re = /<script\b([^>]*)>([\s\S]*?)<\/script>/g;
  const extra = [];
  content = content.replace(re, (all, attrs, body) => { extra.push({ attrs, body }); return ""; });
  const sc = [];
  for (const e of extra) sc.push(e);
  let s2 = scripts;
  const extraS = []; s2 = s2.replace(re, (all, attrs, body) => { extraS.push({ attrs, body }); return ""; });
  return { head, content, scripts: [...sc, ...extraS] };
}

// Correcciones propias de CHAVIX web sobre el Blade original: se reaplican en cada regeneración (no editar el .ts generado a mano).
// [vista, texto del original, texto corregido]
const PARCHES = [
  // En Next la ruta de "Solucionar todo" es /api/siat/solucionador/todo (en Laravel era /api/siat/contingencias/solucionar-todo).
  ["inicio", "/api/siat/contingencias/solucionar-todo", "/api/siat/solucionador/todo"],
  // El año del pie de Inicio es el actual (lo reemplaza modulo/[modulo]/page.tsx en cada petición).
  ["inicio", '<i class="far fa-copyright"></i> 2025', '<i class="far fa-copyright"></i> __ANIO__'],
];
function parchear(k, v) {
  for (const [vista, de, a] of PARCHES) {
    if (vista !== k) continue;
    let n = 0;
    const cambia = (t) => { if (typeof t !== "string") return t; const partes = t.split(de); n += partes.length - 1; return partes.join(a); };
    v.head = cambia(v.head); v.content = cambia(v.content);
    v.scripts = v.scripts.map((sc) => ({ ...sc, body: cambia(sc.body) }));
    if (!n) console.warn(`PARCHE sin efecto en ${k}: no se encontró "${de}" (¿cambió el Blade?)`);
  }
  return v;
}

const vistas = {
  usuariosyroles: ["content/usuariosyroles"],
  sucursales: ["content/sucursales"],
  auditoria: ["administracion/auditoria"],
  configuraciones: ["administracion/configuraciones"],
  seguridad: ["security/audit-dashboard"],
  inicio: ["content/inicio"],
};

fs.mkdirSync(OUT, { recursive: true });
const indice = [];
for (const [k, [p]] of Object.entries(vistas)) {
  let b = read(p);
  if (k === "seguridad") b = b.replace("@extends('layouts.app')", "@extends('menu')");
  const v = parchear(k, extraer(b));
  fs.writeFileSync(`${OUT}/${k}.ts`, `// GENERADO por scripts/nucleo/convert-views.mjs desde ${p}.blade.php — no editar a mano.\nconst v = ${JSON.stringify(v)};\nexport default v;\n`);
  indice.push(k);
  const resto = (v.head + v.content).match(/@\w+|\{\{[^}]*\}\}/g);
  console.log(k, "head", v.head.length, "content", v.content.length, "scripts", v.scripts.length, resto ? "RESTO: " + [...new Set(resto)].slice(0, 12).join(" | ") : "");
}
// login (independiente)
{
  const v = extraer(read("login"), { standalone: true });
  fs.writeFileSync(`${OUT}/login.ts`, `// GENERADO por scripts/nucleo/convert-views.mjs desde login.blade.php\nconst v = ${JSON.stringify(v)};\nexport default v;\n`);
  const resto = v.content.match(/@\w+|\{\{[^}]*\}\}/g);
  console.log("login", v.content.length, v.scripts.length, resto ? "RESTO: " + [...new Set(resto)].slice(0, 12).join(" | ") : "");
}
