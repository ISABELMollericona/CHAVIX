// Extrae los scripts inline de layout (menu/header) a public/js/chavix-*.js y el CSS inline de header/menu.
import fs from "fs";
const SRC = process.env.CHAVIX_SRC ?? "C:/Users/MOLLERICONA/Downloads/CHAVIX/sistemfacturation/resources/views";
const menu = fs.readFileSync(`${SRC}/menu.blade.php`, "utf8").replace(/\{\{--[\s\S]*?--\}\}/g, "");
const header = fs.readFileSync(`${SRC}/layout/header.blade.php`, "utf8").replace(/\{\{--[\s\S]*?--\}\}/g, "");

const inline = (t, desde = 0) => {
  const out = []; const re = /<script\b([^>]*)>([\s\S]*?)<\/script>/g; let m;
  t = t.slice(desde);
  while ((m = re.exec(t))) if (!/\bsrc=/.test(m[1])) out.push(m[2]);
  return out;
};
const arreglar = (s) => s
  .replace(/@if\(session\('register'\) === 'complete'\)[\s\S]*?@endif/g, "")
  .replace(/\{\{\s*route\('logout'\)\s*\}\}/g, "/api/auth/logout")
  .replace(/<input type="hidden" name="_token" value="\{\{\s*csrf_token\(\)\s*\}\}">/g, "")
  .replace(/\{\{\s*csrf_token\(\)\s*\}\}/g, "")
  .replace(/\{\{ \(int\) \(\$siatCfg[^}]*\}\}/g, "0");

const bodyIdx = menu.indexOf("<body>");
const mScripts = inline(menu, bodyIdx).map(arreglar);
const hdrIdx = header.indexOf("</header>");
const hScripts = inline(header, hdrIdx).map(arreglar);
fs.mkdirSync("public/js", { recursive: true });
fs.writeFileSync("public/js/chavix-shell.js", "// GENERADO desde menu.blade.php (scripts inline)\n" + mScripts.map((s) => `(function(){try{\n${s}\n}catch(e){console.error('[chavix-shell]',e)}})();`).join("\n"));
fs.writeFileSync("public/js/chavix-header.js", "// GENERADO desde layout/header.blade.php (scripts inline)\n" + hScripts.map((s) => `(function(){try{\n${s}\n}catch(e){console.error('[chavix-header]',e)}})();`).join("\n"));
// CSS inline del menu (toast) + header
const styles = [...menu.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).concat([...header.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]));
fs.writeFileSync("src/legacy/nucleo/shell-css.ts", `// GENERADO\nexport default ${JSON.stringify(styles.join("\n"))};\n`);
for (const [n, arr] of [["menu", mScripts], ["header", hScripts]]) {
  const r = arr.join("\n").match(/@\w+\(|\{\{[^}]*\}\}|@\w+\b/g);
  console.log(n, arr.length, "scripts", r ? "RESTO: " + [...new Set(r)].slice(0, 15).join(" | ") : "");
}
