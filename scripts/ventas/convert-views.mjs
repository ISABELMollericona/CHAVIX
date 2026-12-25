// Convierte las vistas Blade del módulo Ventas en módulos TS {head, content, scripts} para <VistaLegacy>.
// Uso: node scripts/ventas/convert-views.mjs   (requiere el proyecto Laravel de origen)
// AVISO: notacredito_debito.ts NO se genera aquí y los .ts de ventas tienen parches manuales (Bolivia UTC-4, stock, número de factura). No regenerar sin reaplicarlos; funciones que el Blade no define viven en public/js/chavix-fixes.js.
import fs from "fs";
import path from "path";

const SRC = process.env.CHAVIX_SRC ?? "C:/Users/MOLLERICONA/Downloads/CHAVIX/sistemfacturation/resources/views";
const OUT = "src/legacy/ventas";
const read = (p) => fs.readFileSync(path.join(SRC, p + ".blade.php"), "utf8");

const CFG = { printer_host: '""', printer_port: '"9100"', invoice_ticket_width_mm: "80", printer_name: '""' };

function limpiar(t) {
  t = t.replace(/\{\{--[\s\S]*?--\}\}/g, "");
  t = t.replace(/@include\('([^']+)'\)/g, (_, n) => (n === "modals.print-format-selector" ? limpiar(read(n.replace(/\./g, "/"))) : ""));
  t = t.replace(/@php[\s\S]*?@endphp/g, "");
  t = t.replace(/@json\(\$cajaConsolidado\)/g, "false");
  t = t.replace(/@json\(\\App\\Models\\Configuracion::obtener\('([^']+)'[\s\S]*?\)\)\)?(?=[,\s;)}]|$)/g, (m, k) => { if (!(k in CFG)) throw new Error("config sin mapear: " + k); return CFG[k]; });
  t = t.replace(/\{\{\s*\\App\\Models\\Configuracion::obtener\('printer_connection_type'[^}]*\}\}/g, "false");
  // condiciones: multisucursal/consolidado nunca (modo una sucursal); caja abierta viene del servidor
  t = t.replace(/@if\s*\(((?:[^()]|\((?:[^()]|\([^()]*\))*\))*)\)/g, (_, e) => {
    e = e.trim();
    if (e === "$cajaConsolidado" || e.includes("Sucursales::")) return "<!--IF:false-->";
    if (e.includes("$resumenCaja")) return "<!--IF:cajaAbierta-->";
    throw new Error("@if sin mapear: " + e);
  });
  t = t.replace(/@else\b/g, "<!--ELSE-->").replace(/@endif\b/g, "<!--ENDIF-->");
  t = t.replace(/\{\{\s*asset\('([^']+)'\)\s*\}\}/g, "/$1");
  t = t.replace(/\{\{\s*csrf_token\(\)\s*\}\}/g, "");
  t = t.replace(/@csrf/g, "");
  t = t.replace(/\{\{\s*Auth::id\(\)\s*\}\}/g, "__USER_ID__").replace(/\{\{\s*session\('id_sucursal_usuario', 1\)\s*\}\}/g, "1")
       .replace(/\{\{\s*\$cfgBuscarClienteNombre \? 'true' : 'false'\s*\}\}/g, "__CFG_BUSCAR_CLIENTE_NOMBRE__")
       .replace(/\{\{\s*\(float\) \\App\\Models\\Configuracion::obtener\('siat_tipo_cambio', '6.96'\)\s*\}\}/g, "__CFG_TIPO_CAMBIO__")
       .replace(/\{\{\s*\\App\\Models\\Configuracion::obtener\('detalle_col_lab_marca', 'laboratorio'\)\s*\}\}/g, "__CFG_DETALLE_COL__")
       .replace(/\{\{\s*\\App\\Models\\Configuracion::obtener\('(factura_descuento_por_producto|factura_bonificaciones|factura_mostrar_precio_compra|ventas_catalogo_tabla_resize)', '[01]'\) === '1' \? 'true' : 'false'\s*\}\}/g, (_, k) => "__CFG_" + k.toUpperCase() + "__");
  t = t.replace(/\{\{\s*Auth::check\(\) \? Auth::user\(\)->nombre : 'Usuario'\s*\}\}/g, "__USER_NAME__");
  // rutas de la API portada
  t = t.replace(/\/api\/productos(?![\w/-])/g, "/api/ventas/productos")
       .replace(/\/api\/producto\/codigo\//g, "/api/productos/barcode/")
       .replace(/\/api\/producto\/(?!codigo)/g, "/api/productos/")
       .replace(/\/api\/facturas\/emitir/g, "/api/ventas/emitir")
       .replace(/(['"`])\/clientes\//g, "$1/api/clientes/");
  return t;
}
const seccion = (t, n) => { const m = t.match(new RegExp(`@section\\('${n}'\\)([\\s\\S]*?)@endsection`)); return m ? m[1] : ""; };

function extraer(blade) {
  const t = limpiar(blade);
  const head = seccion(t, "head"); let content = seccion(t, "content"); const scripts = seccion(t, "scripts");
  const re = /<script\b([^>]*)>([\s\S]*?)<\/script>/g;
  const a = [], b = [];
  content = content.replace(re, (_, attrs, body) => { a.push({ attrs, body }); return ""; });
  const s2 = scripts.replace(re, (_, attrs, body) => { b.push({ attrs, body }); return ""; });
  void s2;
  return { head, content, scripts: [...a, ...b] };
}

const vistas = {
  clientes: "content/ventas_clientes", cajayarqueo: "content/ventas_cajayarqueo", cotizacion: "content/ventas_cotizacion",
  facturacion: "content/ventas_facturacion", historial: "content/ventas_historial", devoluciones: "ventas/devoluciones",
};
fs.mkdirSync(OUT, { recursive: true });
for (const [k, p] of Object.entries(vistas)) {
  const v = extraer(read(p));
  fs.writeFileSync(`${OUT}/${k}.ts`, `// GENERADO por scripts/ventas/convert-views.mjs desde ${p}.blade.php — no editar a mano.\nconst v = ${JSON.stringify(v)};\nexport default v;\n`);
  const resto = (v.head + v.content + v.scripts.map((s) => s.body).join("")).match(/@(?:if|foreach|php|include|json|csrf|can|auth)\b|\{\{[^}]*\}\}/g);
  console.log(k, "head", v.head.length, "content", v.content.length, "scripts", v.scripts.length, resto ? "RESTO: " + [...new Set(resto)].slice(0, 10).join(" | ") : "");
}
