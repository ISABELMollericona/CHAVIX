// Convierte layout/aside.blade.php y layout/header.blade.php en plantillas con marcas <!--IF:expr--> evaluadas en servidor.
import fs from "fs";
const SRC = process.env.CHAVIX_SRC ?? "C:/Users/MOLLERICONA/Downloads/CHAVIX/sistemfacturation/resources/views";
const rd = (p) => fs.readFileSync(`${SRC}/${p}.blade.php`, "utf8").replace(/\{\{--[\s\S]*?--\}\}/g, "");

const ROL = /auth\(\)->user\(\)\s*&&\s*auth\(\)->user\(\)->rol\s*&&\s*auth\(\)->user\(\)->rol->tienePermiso\(/g;
function expr(e) {
  return e.replace(/auth\(\)->check\(\)/g, "true").replace(ROL, "P(").replace(/auth\(\)->user\(\)->rol->tienePermiso\(/g, "P(")
    .replace(/\\App\\Support\\Sucursales::habilitado\(\)/g, "MULTI")
    .replace(/\\App\\Support\\Sucursales::tienePermiso\(auth\(\)->user\(\),\s*'(\w+)'\)/g, "SUC('$1')")
    .replace(/\$(\w+)\s*>\s*0/g, "(V.$1>0)")
    .replace(/\$cufdAlerta(\[[^\]]+\])?(\s*\?\?\s*\w+)?/g, "false");
}

const asideScripts = [];

function plantilla(t) {
  t = t.replace(/@php([\s\S]*?)@endphp/g, (_, body) => {
    const lines = [...body.matchAll(/if\s*\((.+?)\)\s*\$(\w+)\+\+;/g)].map((m) => `if(${expr(m[1])})V.${m[2]}++;`);
    const ini = [...body.matchAll(/\$(\w+)\s*=\s*0;/g)].map((m) => `V.${m[1]}=0;`);
    return ini.length || lines.length ? `<!--PHP:${[...ini, ...lines].join("")}-->` : "";
  });
  const bal = "((?:[^()]|\\((?:[^()]|\\((?:[^()]|\\([^()]*\\))*\\))*\\))*)";
  t = t.replace(new RegExp("@if\\s*\\(" + bal + "\\)", "g"), (_, e) => `<!--IF:${expr(e.trim())}-->`);
  t = t.replace(new RegExp("@elseif\\s*\\(" + bal + "\\)", "g"), (_, e) => `<!--ELIF:${expr(e.trim())}-->`);
  t = t.replace(/@else\b/g, "<!--ELSE-->").replace(/@endif\b/g, "<!--ENDIF-->").replace(/@csrf/g, "");
  t = t.replace(/\{\{\s*((?:Request::is\('[^']+'\)\s*\|\|\s*)*Request::is\('[^']+'\))\s*\?\s*'(\w+)'\s*:\s*''\s*\}\}/g, (_, e, cls) => {
    const pats = [...e.matchAll(/Request::is\('([^']+)'\)/g)].map((m) => m[1]);
    return `{{ACT:${cls}:${pats.join(",")}}}`;
  });
  t = t.replace(/\{\{\s*\$siatOpen \? '(\w+)' : ''\s*\}\}/g, "{{ACT:$1:modulo/impuestos,modulo/siat_*,modulo/test-panel}}");
  t = t.replace(/\{\{\s*asset\('([^']+)'\)\s*\}\}/g, "/$1").replace(/\{\{\s*route\('logout'\)\s*\}\}/g, "/api/auth/logout").replace(/\{\{\s*csrf_token\(\)\s*\}\}/g, "");
  t = t.replace(/\{\{\s*\$tituloModulo\s*\}\}/g, "__TITULO__")
    .replace(/\{\{\s*Auth::user\(\) \? strtoupper\(substr\(Auth::user\(\)->nombre, 0, 1\)\) : 'I'\s*\}\}/g, "__INICIAL__")
    .replace(/\{\{\s*Auth::user\(\) \? Auth::user\(\)->nombre : 'Invitado'\s*\}\}/g, "__NOMBRE__");
  return t;
}

let aside = rd("layout/aside");
aside = aside.replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, (s) => { asideScripts.push(s.replace(/<\/?script[^>]*>/g, "")); return ""; });
aside = plantilla(aside);

const header = rd("layout/header");
const hs = header.indexOf('<div id="cufd-modal-overlay"');
const he = header.indexOf("</header>") + "</header>".length;
let hdr = plantilla(header.slice(hs, he)).replace(/<!--IF:[^>]*(?:SUC|MULTI)[^>]*-->[\s\S]*?<!--ENDIF-->/g, "");
const arr = (n) => {
  const m = header.match(new RegExp("\\$" + n + "\\s*=\\s*\\[([\\s\\S]*?)\\];"));
  return Object.fromEntries([...m[1].matchAll(/'([^']+)'\s*=>\s*'([^']+)'/g)].map((x) => [x[1], x[2]]));
};
const titulos = { modulos: arr("moduloNombres"), directas: arr("rutasDirectas") };

fs.writeFileSync("src/legacy/nucleo/layout.ts",
  "// GENERADO por scripts/nucleo/convert-layout.mjs desde layout/aside.blade.php y layout/header.blade.php\n" +
  `export const ASIDE = ${JSON.stringify(aside)};\nexport const HEADER = ${JSON.stringify(hdr)};\nexport const TITULOS = ${JSON.stringify(titulos)};\n`);
fs.writeFileSync("public/js/chavix-aside.js", "// GENERADO desde layout/aside.blade.php\n" + asideScripts.map((s) => `(function(){try{\n${s}\n}catch(e){console.error('[chavix-aside]',e)}})();`).join("\n"));
const resto = (aside + hdr).match(/@\w+\b|\{\{[^}]*\}\}/g);
console.log("aside", aside.length, "header", hdr.length, "scripts", asideScripts.length, resto ? "RESTO: " + [...new Set(resto)].filter((x) => !/^\{\{ACT/.test(x)).slice(0, 20).join(" | ") : "");
console.log([...new Set([...aside.matchAll(/<!--(?:IF|ELIF|PHP):([^>]*?)-->/g)].map((m) => m[1]))].filter((x) => !/^P\('[^']+',\s*'\w+'\)$/.test(x)).slice(0, 40).join("\n"));
