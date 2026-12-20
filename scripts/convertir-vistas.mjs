// Convierte vistas Blade del original a fragmentos HTML en public/legacy (se montan con <LegacyView>).
// Uso: node scripts/convertir-vistas.mjs <ruta views Laravel>
import fs from "node:fs";
import path from "node:path";
const base = process.argv[2] ?? "C:/Users/MOLLERICONA/Downloads/CHAVIX/sistemfacturation/resources/views";
const vistas = {
  ventas_informes: "content/ventas_informes", inventario_informes: "content/inventario_informesreportes", inicio: "content/inicio",
  reportes_dashboard: "reportes/dashboard", analisis_abc: "analisis/clasificacion-abc", analisis_movimientos: "analisis/movimientos-inventario",
  reportes_ventas: "content/reportes_ventas", reportes_inventario: "content/reportes_inventario",
};
const sec = (s, n) => { const m = s.match(new RegExp(`@section\\('${n}'\\)([\\s\\S]*?)@endsection`)); return m ? m[1] : ""; };
for (const [out, rel] of Object.entries(vistas)) {
  let s = fs.readFileSync(path.join(base, rel + ".blade.php"), "utf8");
  s = s.replace(/\{\{--[\s\S]*?--\}\}/g, "");
  let html = sec(s, "head") + sec(s, "content") + sec(s, "scripts");
  html = html
    .replace(/\{\{\s*date\('Y-m-01'\)\s*\}\}/g, "__PRIMER_DIA__").replace(/\{\{\s*now\(\)->startOfMonth\(\)->format\('Y-m-d'\)\s*\}\}/g, "__PRIMER_DIA__")
    .replace(/\{\{\s*(date\('Y-m-d'\)|now\(\)->format\('Y-m-d'\))\s*\}\}/g, "__HOY__")
    .replace(/\{\{\s*Auth::user\(\) \? Auth::user\(\)->nombre : 'Usuario'\s*\}\}/g, "__NOMBRE__")
    .replace(/\{\{\s*session\('_nombre',\s*' Principal'\)\s*\}\}/g, "Principal")
    .replace(/\{\{\s*Auth::user\(\)->id_ \?\? ''\s*\}\}/g, "")
    .replace(/\/api\/reportes-ventas\//g, "/api/reportes/ventas/").replace(/\/api\/reportes-inventario\//g, "/api/reportes/inventario/");
  html = html
    .replace(/@php[\s\S]*?@endphp/g, "")
    .replace(/\{\{\s*date\('Y'\) \. '-01-01'\s*\}\}/g, "__ANIO__-01-01")
    .replace(/\{\{\s*\\App\\Models\\Configuracion::obtener\("empresa_nombre", "CHAVIX"\)\s*\}\}/g, "__EMPRESA__")
    .replace(/@include\('modals\.print-format-selector'\)/g, () => fs.readFileSync(path.join(base, "modals/print-format-selector.blade.php"), "utf8"));
  const resto = html.match(/\{\{[\s\S]*?\}\}|@(if|foreach|php|include|csrf)\b/g);
  if (resto) console.warn(out, "Blade sin convertir:", [...new Set(resto)].slice(0, 5));
  fs.writeFileSync(`public/legacy/${out}.html`, html);
}
