import { numeroEnLetras } from "@/lib/siat/letras";
import { sql } from "drizzle-orm";
import { filas, N } from "./q";

export async function cfg(clave: string, def = ""): Promise<string> {
  try { const r = await filas(sql`SELECT valor FROM configuraciones WHERE clave=${clave} LIMIT 1`); return r[0]?.valor ?? def; } catch { return def; }
}
export async function guardarCfg(clave: string, valor: string) {
  await filas(sql`INSERT INTO configuraciones (clave, valor) VALUES (${clave}, ${valor}) ON CONFLICT (clave) DO UPDATE SET valor=EXCLUDED.valor, updated_at=NOW()`);
}

const ESC = "\x1B", GS = "\x1D", NL = "\n";
const C = ESC + "a\x01", L = ESC + "a\x00", B1 = ESC + "E\x01", B0 = ESC + "E\x00", CUT = GS + "V\x41\x00";
const sep = "-".repeat(42) + NL;
const m = (v: unknown) => N(v).toFixed(2);

const TABLAS: Record<string, number> = { CP437: 0, CP850: 2, CP858: 19 };
const ACENTOS: Record<string, number> = { "á": 160, "é": 130, "í": 161, "ó": 162, "ú": 163, "ñ": 164, "Ñ": 165, "ü": 129, "Ü": 154, "¿": 168, "¡": 173, "Á": 65, "É": 69, "Í": 73, "Ó": 79, "Ú": 85, "°": 248, "º": 248 };
export function codificar(texto: string, charset: string): Uint8Array {
  const t = TABLAS[charset] !== undefined ? charset : "CP437";
  const bytes: number[] = [0x1b, 0x40, 0x1b, 0x74, TABLAS[t]];
  const body = texto.startsWith(ESC + "@") ? texto.slice(2) : texto;
  for (const ch of body) { const c = ch.codePointAt(0)!; bytes.push(c < 128 ? c : ACENTOS[ch] ?? 63); }
  return Uint8Array.from(bytes);
}

type Emp = { nombre: string; nit: string; dir: string; ciudad: string; tel: string; suc: string };
async function empresa(): Promise<Emp> {
  const [nombre, nit, dir, ciudad, tel, suc] = await Promise.all(["empresa_nombre", "empresa_nit", "empresa_direccion", "empresa_ciudad", "empresa_telefono", "empresa_sucursal"].map((k, i) => cfg(k, i === 0 ? "CHAVIX" : i === 5 ? "0" : "")));
  return { nombre, nit, dir, ciudad, tel, suc };
}
const fechaFmt = (v: unknown) => { const d = v ? new Date(v as string) : new Date(); return d.toLocaleString("es-BO", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: true }); };

export async function escposNotaVenta(id: number): Promise<string | null> {
  const [f] = await filas(sql`SELECT f.*, c.nombre AS cn, c.nit_ci AS cnit FROM facturas f LEFT JOIN clientes c ON c.id=f.id_cliente WHERE f.id=${id}`);
  if (!f) return null;
  const ds = await filas(sql`SELECT d.cantidad, d.precio_unitario, d.subtotal, p."Nombre_comercial" AS nombre FROM detalle_factura d LEFT JOIN productos p ON p.id=d.id_producto WHERE d.id_factura=${id} ORDER BY d.id`);
  const e = await empresa();
  let o = ESC + "@" + C + B1 + "NOTA DE VENTA" + B0 + NL + C + B1 + e.nombre + B0 + NL + C + (e.suc === "0" ? "CASA MATRIZ" : "SUCURSAL " + e.suc) + NL + C + "NIT: " + e.nit + NL + sep;
  o += L + B1 + "NOTA DE VENTA N°: " + String(f.id).padStart(7, "0") + B0 + NL + L + "FECHA: " + fechaFmt(f.fecha_emision ?? f.fecha ?? f.created_at) + NL;
  o += L + "CLIENTE: " + (f.cn ?? "CONSUMIDOR FINAL") + NL + L + "NIT/CI: " + (f.cliente_nit_ci ?? f.cnit ?? "1") + NL + sep;
  for (const d of ds) {
    const sub = d.subtotal ?? N(d.cantidad) * N(d.precio_unitario);
    o += B1 + String(d.nombre ?? "Producto").slice(0, 42) + B0 + NL + m(d.cantidad) + " x Bs " + m(d.precio_unitario) + " = Bs " + m(sub) + NL;
  }
  o += sep + L + B1 + "TOTAL Bs " + m(f.total) + B0 + NL + C + B1 + "Son: " + numeroEnLetras(N(f.total)) + B0 + NL + C + NL + "¡Gracias por su preferencia!" + NL + NL + NL + CUT;
  return o;
}

const LEY = "ESTA FACTURA CONTRIBUYE AL DESARROLLO DEL PAÍS, EL USO ILÍCITO SERÁ SANCIONADO PENALMENTE DE ACUERDO A LEY";
export async function escposFactura(id: number): Promise<{ esc: string; notaVenta: boolean } | null> {
  const [f] = await filas(sql`SELECT f.*, c.nombre AS cn, c.nit_ci AS cnit FROM facturas f LEFT JOIN clientes c ON c.id=f.id_cliente WHERE f.id=${id}`);
  if (!f) return null;
  if (!f.cuf && !f.estado_siat && f.estado !== "PENDIENTE_SIAT") { const n = await escposNotaVenta(id); return n ? { esc: n, notaVenta: true } : null; }
  const ds = await filas(sql`SELECT d.cantidad, d.precio_unitario, d.descuento_tipo, d.descuento_valor, p.codigo, p."Nombre_comercial" AS nombre, COALESCE(u.nombre,'Unidad') AS unidad
    FROM detalle_factura d LEFT JOIN productos p ON p.id=d.id_producto LEFT JOIN unidad_medida u ON u.id=p.id_unidad_medida WHERE d.id_factura=${id} ORDER BY d.id`);
  const e = await empresa();
  const ley = (f.leyenda_seleccionada || await cfg("factura_leyenda")).trim();
  const BIG = GS + "!\x11", BIG0 = GS + "!\x00";
  let o = ESC + "@" + C + B1 + BIG + e.nombre.toUpperCase() + BIG0 + B0 + NL + C + B1 + "(Con Derecho a Crédito Fiscal)" + NL + "Casa Matriz" + NL + "No. Punto de Venta " + (f.codigo_punto_venta ?? 0) + B0 + NL;
  if (e.dir) o += C + B1 + e.dir + B0 + NL; if (e.tel) o += C + B1 + "Tel. " + e.tel + B0 + NL; if (e.ciudad) o += C + B1 + e.ciudad + " - Bolivia" + B0 + NL;
  o += sep + L + B1 + "NIT:" + B0 + " " + (e.nit || "{NIT}") + NL + L + B1 + "FACTURA N°:" + B0 + " " + String(f.numero_factura ?? f.id).padStart(7, "0") + NL;
  if (f.cuf) o += L + B1 + "CÓD. AUTORIZACIÓN:" + B0 + " " + f.cuf + NL;
  o += sep + L + B1 + "NOMBRE/RAZÓN SOCIAL:" + B0 + " " + (f.cn ?? "CONSUMIDOR FINAL") + NL + L + B1 + "NIT/CI/CEX:" + B0 + " " + (f.cliente_nit_ci || f.cnit || "1") + NL;
  o += L + B1 + "FECHA DE EMISIÓN:" + B0 + " " + fechaFmt(f.fecha_emision ?? f.fecha) + NL + sep + C + B1 + "DETALLE" + B0 + NL;
  let subG = 0, descG = 0;
  for (const d of ds) {
    const q = N(d.cantidad) || 1, pr = N(d.precio_unitario), bruto = q * pr;
    const desc = d.descuento_tipo === "PORCENTAJE" ? bruto * N(d.descuento_valor) / 100 : N(d.descuento_valor);
    const sub = Math.round((bruto - desc) * 100) / 100; subG += sub + desc; descG += desc;
    const l1 = `${d.codigo ?? ""} - ${d.nombre ?? "Producto"}`.slice(0, 42), a = m(q) + " X " + m(pr), b = m(sub);
    o += B1 + l1 + B0 + NL + B1 + "Unidad de Medida: " + d.unidad + B0 + NL + B1 + a + " ".repeat(Math.max(1, 42 - a.length - b.length - 1)) + b + B0 + NL;
  }
  const desT = descG + N(f.descuento_valor);
  o += sep + L + B1 + "SUBTOTAL Bs " + m(subG) + NL + "DESCUENTO Bs " + m(desT) + NL + "TOTAL Bs " + m(f.total) + NL + "MONTO A PAGAR Bs " + m(f.total) + B0 + NL + sep;
  o += C + B1 + "Son: " + numeroEnLetras(N(f.total)) + B0 + NL + sep;
  o += C + B1 + "Son: " + numeroEnLetras(N(f.total)) + B0 + NL + sep;
  o += C + B1 + LEY + B0 + NL;
  if (ley && ley.replace(/\s+/g, " ") !== LEY) o += C + B1 + ley + B0 + NL;
  const fuera = f.codigo_emision_siat != null && Number(f.codigo_emision_siat) !== 1;
  o += C + B1 + (fuera
    ? '"Este documento es la Representación Gráfica de un Documento Fiscal Digital emitido fuera de línea, verifique su envío con su proveedor o en la página web www.impuestos.gob.bo"'
    : '"Este documento es la Representación Gráfica de un Documento Fiscal Digital emitido en una modalidad de facturación en línea"') + B0 + NL;
  return { esc: o + NL + NL + CUT, notaVenta: false };
}

export async function escposCotizacion(id: number): Promise<string | null> {
  const [c] = await filas(sql`SELECT * FROM cotizaciones WHERE id=${id}`);
  if (!c) return null;
  const ds = await filas(sql`SELECT d.cantidad, d.precio_unitario, p."Nombre_comercial" AS nombre FROM detalle_cotizaciones d LEFT JOIN productos p ON p.id=d.id_producto WHERE d.id_cotizacion=${id} ORDER BY d.id`);
  const e = await empresa();
  let o = ESC + "@" + C + B1 + "*** COTIZACIÓN ***" + B0 + NL + C + B1 + e.nombre.toUpperCase() + B0 + NL + C + B1 + (e.suc === "0" ? "CASA MATRIZ" : "SUCURSAL " + e.suc) + B0 + NL;
  if (e.nit) o += C + B1 + "NIT: " + e.nit + B0 + NL; if (e.dir) o += C + B1 + e.dir + B0 + NL; if (e.ciudad) o += C + B1 + e.ciudad + B0 + NL; if (e.tel) o += C + B1 + "Telf: " + e.tel + B0 + NL;
  o += sep + C + B1 + "COT Nº " + (c.nro_cotizacion ?? String(c.id).padStart(7, "0")) + B0 + NL + L + B1 + "FECHA: " + fechaFmt(c.created_at) + B0 + NL;
  if (c.oferta_valida) o += L + B1 + "VÁLIDA POR: " + c.oferta_valida + B0 + NL;
  o += sep;
  if (c.nombre_cliente || c.nit_ci) {
    if (c.nombre_cliente) o += L + B1 + "CLIENTE:" + B0 + " " + c.nombre_cliente + NL;
    if (c.nit_ci) o += L + B1 + "NIT/CI:" + B0 + " " + c.nit_ci + NL;
    o += sep;
  }
  const pad = (t: string, n: number, izq = false) => (izq ? t.padStart(n) : t.padEnd(n));
  o += C + B1 + "VIGENTE" + B0 + NL + B1 + pad("Descripcion", 20) + pad("Cant", 5, true) + pad("P.Unit", 9, true) + pad("Subt.", 9, true) + B0 + NL;
  for (const d of ds) {
    const q = N(d.cantidad), pr = N(d.precio_unitario);
    o += B1 + pad(String(d.nombre ?? "Producto").slice(0, 20), 20) + pad(m(q), 5, true) + pad(m(pr), 9, true) + pad(m(q * pr), 9, true) + B0 + NL;
  }
  if (N(c.descuento) > 0) o += L + B1 + "DESCUENTO: -Bs " + m(c.descuento) + B0 + NL;
  o += sep + L + B1 + "TOTAL Bs " + m(c.total) + B0 + NL + sep;
  if (c.forma_pago) o += L + B1 + "Forma de Pago: " + c.forma_pago + B0 + NL;
  if (c.disposicion_entrega) o += L + B1 + "Lugar de Entrega: " + c.disposicion_entrega + B0 + NL;
  if (c.glosa) o += L + B1 + "OBSERVACIONES:" + B0 + NL + L + String(c.glosa).replace(/(.{1,38})(\s|$)/g, "$1\n") ;
  o += sep + C + B1 + "Esta cotización es válida por " + (c.oferta_valida ?? "5 días") + B0 + NL + C + B1 + "¡Gracias por su preferencia!" + B0 + NL + NL + NL + NL + CUT;
  return o;
}
