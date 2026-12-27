import { sql, type SQL } from "drizzle-orm";
import { filas, N, r2, hoy, STOCK_POR_PRODUCTO } from "./q";

// Un filtro no numérico o una fecha mal escrita en la URL no deben romper la consulta.
const num = (v: string | null) => Number(v) || 0;
const fecha = (v: string | null, def: string) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : def);

export async function resumenInventario() {
  const [r] = await filas(sql`SELECT
      COUNT(*) AS total_productos,
      COALESCE(SUM(s.stock_total),0) AS items,
      COALESCE(SUM(s.stock_total * p."Precio_compra"),0) AS vinv,
      COALESCE(SUM(s.stock_total * p."Precio_venta"),0) AS vven,
      COUNT(*) FILTER (WHERE COALESCE(s.stock_total,0) <= 0) AS sin_stock,
      COUNT(*) FILTER (WHERE s.stock_total > 0 AND s.stock_total <= 5) AS stock_bajo
    FROM productos p LEFT JOIN ${STOCK_POR_PRODUCTO} s ON s.id_producto = p.id WHERE ${VISIBLE}`);
  return {
    total_productos: N(r.total_productos), total_items: Math.trunc(N(r.items)), valor_inventario: r2(N(r.vinv)),
    valor_venta: r2(N(r.vven)), valor_total: r2(N(r.vinv)), sin_stock: N(r.sin_stock), stock_bajo: N(r.stock_bajo), productos: [],
  };
}

function filtrosProd(p: URLSearchParams): SQL[] {
  const w: SQL[] = [];
  if (p.get("id_marca")) w.push(sql`p.id_marca = ${num(p.get("id_marca"))}`);
  if (p.get("id_laboratorio")) w.push(sql`p.id_laboratorio = ${num(p.get("id_laboratorio"))}`);
  if (p.get("id_categoria")) w.push(sql`sc.id_categoria = ${num(p.get("id_categoria"))}`);
  if (p.get("id_subcategoria")) w.push(sql`p.id_subcategoria = ${num(p.get("id_subcategoria"))}`);
  if (p.get("medicamento_controlado")) w.push(sql`p."Medicamento_controlado" = true`);
  if (p.get("receta_medica")) w.push(sql`p.receta_medica = true`);
  if (p.get("solo_stock")) w.push(sql`COALESCE(s.stock_total,0) > 0`);
  return w;
}
// Un producto inactivado deja de listarse, salvo que todavía tenga existencias físicas.
const VISIBLE = sql`(COALESCE(p.estado,'ACTIVO') <> 'INACTIVO' OR COALESCE(s.stock_total,0) > 0)`;
function filtroStock(p: URLSearchParams): SQL[] {
  const f = p.get("filtro");
  if (f === "sin_stock") return [sql`COALESCE(s.stock_total,0) <= 0`];
  if (f === "stock_bajo") return [sql`s.stock_total > 0 AND s.stock_total <= 5`];
  if (f === "stock_alto") return [sql`s.stock_total > 100`];
  return [];
}
const donde = (w: SQL[]) => (w.length ? sql`WHERE ${sql.join(w, sql` AND `)}` : sql``);

export async function listadoInventario(p: URLSearchParams) {
  const w = [VISIBLE, ...filtrosProd(p), ...filtroStock(p)];
  const data = await filas(sql`SELECT p.id, p.codigo, p."Nombre_comercial" AS nombre, COALESCE(m.nombre,'') AS marca, p."Cod_barrras" AS codigo_barras,
      p."Precio_compra" AS precio_compra, p."Precio_venta" AS precio_venta, COALESCE(s.stock_total,0) AS stock,
      (COALESCE(s.stock_total,0) * p."Precio_compra") AS total_compra, (COALESCE(s.stock_total,0) * p."Precio_venta") AS total_venta,
      COALESCE(l.nombre,'') AS laboratorio, COALESCE(c.nombre,'') AS categoria, COALESCE(sc.nombre,'') AS subcategoria,
      p."Medicamento_controlado" AS medicamento_controlado, p.receta_medica
    FROM productos p LEFT JOIN ${STOCK_POR_PRODUCTO} s ON s.id_producto = p.id
    LEFT JOIN marca m ON m.id=p.id_marca LEFT JOIN laboratorios l ON l.id=p.id_laboratorio
    LEFT JOIN subcategoria sc ON sc.id=p.id_subcategoria LEFT JOIN categoria c ON c.id=sc.id_categoria
    ${donde(w)} ORDER BY p."Nombre_comercial" LIMIT 5000`);
  const productos = data.map((x) => ({ ...x, precio_compra: N(x.precio_compra), precio_venta: N(x.precio_venta), stock: N(x.stock), total_compra: N(x.total_compra), total_venta: N(x.total_venta), medicamento_controlado: x.medicamento_controlado ? 1 : 0, receta_medica: x.receta_medica ? 1 : 0 }));
  return {
    productos, total_productos: productos.length, total_items: Math.trunc(productos.reduce((s, x) => s + x.stock, 0)),
    valor_inventario: r2(productos.reduce((s, x) => s + x.total_compra, 0)), valor_venta: r2(productos.reduce((s, x) => s + x.total_venta, 0)),
  };
}

export async function opcionesFiltro() {
  const q = (t: string, extra = "") => filas(sql.raw(`SELECT id, nombre${extra} FROM ${t} WHERE estado='ACTIVO' ORDER BY nombre`));
  const [marcas, laboratorios, categorias, subcategorias] = await Promise.all([q("marca"), q("laboratorios"), q("categoria"), q("subcategoria", ", id_categoria")]);
  return { marcas, laboratorios, categorias, subcategorias };
}

export async function movimientosInv(p: URLSearchParams) {
  const tipo = p.get("tipo") || "", inicio = p.get("inicio") || hoy(), fin = p.get("fin") || hoy();
  const t = tipo === "ingreso" ? sql`AND m.tipo='INGRESO'` : tipo === "salida" ? sql`AND m.tipo='SALIDA'` : sql``;
  const ms = await filas(sql`SELECT m.created_at, m.tipo, m.cantidad, pr."Nombre_comercial" AS producto, u.nombre AS resp
    FROM movimientos_inventario m LEFT JOIN productos pr ON pr.id=m.id_producto LEFT JOIN usuarios u ON u.id=m.id_usuario
    WHERE m.created_at - interval '4 hours' BETWEEN ${inicio}::timestamp AND ${fin}::timestamp ${t} ORDER BY m.created_at DESC LIMIT 500`);
  const ing = ms.filter((m) => m.tipo === "INGRESO"), sal = ms.filter((m) => m.tipo === "SALIDA");
  return {
    movimientos: ms.map((m) => ({ fecha: new Date(new Date(m.created_at).getTime() - 4 * 3600_000).toISOString().slice(0, 16).replace("T", " "), tipo: m.tipo ?? "movimiento", producto: m.producto ?? "N/A", cantidad: N(m.cantidad), responsable: m.resp ?? "Sistema" })),
    total_movimientos: ms.length, total_ingresos: ing.reduce((s, m) => s + N(m.cantidad), 0), total_salidas: sal.reduce((s, m) => s + N(m.cantidad), 0),
    entradas: ing.length, salidas: sal.length,
  };
}

// Una venta solo se toma de la factura si la factura existe; los movimientos de venta sin factura
// (salida manual con motivo "venta", datos antiguos) también movieron stock y deben verse.
const VENTA_FACTURADA = sql.raw(`((upper(COALESCE(m.subtipo,'')) = 'FACTURA' OR (m.subtipo IS NULL AND lower(COALESCE(m.motivo,'')) = 'venta'))
  AND EXISTS (SELECT 1 FROM facturas fx JOIN detalle_factura dx ON dx.id_factura = fx.id WHERE fx.numero_factura = m.documento_referencia AND dx.id_producto = m.id_producto))`);
// Movimientos sin documento de compra/venta propio (ajustes, devoluciones, traspasos, descartes).
const SIN_DOCUMENTO = sql`upper(COALESCE(m.subtipo, m.motivo, '')) NOT IN ('COMPRA', 'COMPRA A PROVEEDOR', 'ANULACION_COMPRA', 'ANULACION_VENTA') AND NOT ${VENTA_FACTURADA}`;
// Un lote descartado o agotado ya no vence.
const LOTE_VIGENTE = sql.raw("estado <> 'DESCARTADO' AND cantidad_actual > 0");

export async function entradasSalidas(p: URLSearchParams) {
  const inicio = fecha(p.get("inicio"), hoy()), fin = fecha(p.get("fin"), hoy());
  const w = [VISIBLE, ...filtrosProd(p), ...filtroStock(p)];
  const prods = await filas(sql`SELECT p.id, p.codigo, p."Nombre_comercial" AS nombre, COALESCE(ff.nombre,'') AS forma_farmaceutica,
      COALESCE(p."Concentracion",'') AS concentracion, COALESCE(l.nombre,'') AS laboratorio, p."Precio_compra" AS costo, COALESCE(s.stock_total,0) AS cantidad_actual
    FROM productos p LEFT JOIN ${STOCK_POR_PRODUCTO} s ON s.id_producto=p.id LEFT JOIN laboratorios l ON l.id=p.id_laboratorio
    LEFT JOIN forma_farmaceutica ff ON ff.id=p.id_forma_farmaceutica LEFT JOIN subcategoria sc ON sc.id=p.id_subcategoria
    ${donde(w)} ORDER BY p."Nombre_comercial" LIMIT 3000`);
  if (!prods.length) return { movimientos: [], total_cantidad: 0, total_costo: 0 };
  const rg = (col: string) => sql.raw(`DATE(${col}) BETWEEN '${inicio.replace(/[^0-9-]/g, "")}' AND '${fin.replace(/[^0-9-]/g, "")}'`);
  const mapa = async (q: SQL) => new Map((await filas(q)).map((x) => [Number(x.id_producto), N(x.total)]));
  const [compras, ingresos, ventas, salidas, venc, neto] = await Promise.all([
    mapa(sql`SELECT dc.id_producto, SUM(dc.cantidad) AS total FROM detalle_compras dc JOIN compras c ON c.id=dc.id_compra WHERE dc.activo AND c.estado='ACTIVO' AND ${rg("c.created_at - interval '4 hours'")} GROUP BY 1`),
    mapa(sql`SELECT id_producto, SUM(cantidad) AS total FROM movimientos_inventario m WHERE tipo='INGRESO' AND ${SIN_DOCUMENTO} AND ${rg("created_at - interval '4 hours'")} GROUP BY 1`),
    mapa(sql`SELECT d.id_producto, SUM(d.cantidad) AS total FROM detalle_factura d JOIN facturas f ON f.id=d.id_factura WHERE COALESCE(f.estado,'')<>'ANULADA' AND ${rg("COALESCE(f.fecha_emision, f.fecha) - interval '4 hours'")} GROUP BY 1`),
    mapa(sql`SELECT id_producto, SUM(cantidad) AS total FROM movimientos_inventario m WHERE tipo='SALIDA' AND ${SIN_DOCUMENTO} AND ${rg("created_at - interval '4 hours'")} GROUP BY 1`),
    filas(sql`SELECT id_producto, MIN(fecha_vencimiento)::text AS v FROM lotes_medicamentos WHERE ${LOTE_VIGENTE} AND fecha_vencimiento >= (now() AT TIME ZONE 'America/La_Paz')::date GROUP BY 1`),
    // Cambio neto de stock desde el inicio del periodo: stock anterior = actual - neto.
    mapa(sql`SELECT id_producto, SUM(CASE WHEN tipo='INGRESO' THEN cantidad ELSE -cantidad END) AS total FROM movimientos_inventario
      WHERE DATE(created_at - interval '4 hours') >= ${inicio}::date GROUP BY 1`),
  ]);
  const vm = new Map(venc.map((x) => [Number(x.id_producto), x.v as string]));
  const data = prods.map((p) => {
    const id = Number(p.id), c = compras.get(id) ?? 0, i = ingresos.get(id) ?? 0, v = ventas.get(id) ?? 0, s = salidas.get(id) ?? 0;
    const act = N(p.cantidad_actual), costo = N(p.costo);
    return { id, codigo: p.codigo ?? "", nombre: p.nombre ?? "", forma_farmaceutica: p.forma_farmaceutica, concentracion: p.concentracion, laboratorio: p.laboratorio,
      cantidad_anterior: r2(act - (neto.get(id) ?? 0)), compras: r2(c), ingresos: r2(i), ventas: r2(v), salidas: r2(s), cantidad_actual: r2(act),
      costo: r2(costo), total_costo: r2(act * costo), vencimiento: vm.get(id) ?? "" };
  });
  return { movimientos: data, total_cantidad: r2(data.reduce((s, x) => s + x.cantidad_actual, 0)), total_costo: r2(data.reduce((s, x) => s + x.total_costo, 0)) };
}

export async function caducidades(p: URLSearchParams) {
  const rango = p.get("rango") || "vencido";
  const cond = rango === "vencido" ? sql`l.fecha_vencimiento < (now() AT TIME ZONE 'America/La_Paz')::date`
    : rango === "mes" ? sql`l.fecha_vencimiento BETWEEN (now() AT TIME ZONE 'America/La_Paz')::date AND (now() AT TIME ZONE 'America/La_Paz')::date + INTERVAL '1 month'`
    : rango === "trimestre" ? sql`l.fecha_vencimiento BETWEEN (now() AT TIME ZONE 'America/La_Paz')::date AND (now() AT TIME ZONE 'America/La_Paz')::date + INTERVAL '3 months'`
    : rango === "semestre" ? sql`l.fecha_vencimiento BETWEEN (now() AT TIME ZONE 'America/La_Paz')::date AND (now() AT TIME ZONE 'America/La_Paz')::date + INTERVAL '6 months'` : sql`TRUE`;
  try {
    const d = await filas(sql`SELECT p."Nombre_comercial" AS nombre, l.numero_lote AS lote, l.fecha_vencimiento::text AS fecha_vencimiento, l.cantidad_actual AS stock
      FROM lotes_medicamentos l JOIN productos p ON p.id=l.id_producto WHERE ${cond} AND l.estado <> 'DESCARTADO' AND l.cantidad_actual > 0 ORDER BY l.fecha_vencimiento LIMIT 500`);
    const [v] = await filas(sql`SELECT COUNT(*) AS n FROM lotes_medicamentos WHERE ${LOTE_VIGENTE} AND fecha_vencimiento < (now() AT TIME ZONE 'America/La_Paz')::date`);
    return { productos: d.map((x) => ({ ...x, stock: N(x.stock) })), vencidos: N(v.n) };
  } catch { return { productos: [], vencidos: 0, error: "Tabla de lotes no disponible" }; }
}

export async function kardex(p: URLSearchParams) {
  const inicio = fecha(p.get("inicio"), `${hoy().slice(0, 4)}-01-01`), fin = fecha(p.get("fin"), hoy());
  const codigo = p.get("codigo") || "", campo = p.get("campo") || "todo", like = `%${codigo}%`;
  const out: { ts: number; fecha: string; producto: string; tipo: string; descripcion: string; entrada: number; salida: number; precio_compra: number; precio_venta: number; vencimiento: string; usuario: string }[] = [];
  const warnings: string[] = [];
  const fmt = (v: unknown) => new Date(v as string).toISOString().slice(0, 16).replace("T", " ");
  const pf = (a: string, extra: SQL[] = []) => {
    if (!codigo) return sql``;
    const prod = sql`${sql.raw(a)}."Nombre_comercial" ILIKE ${like}`, cod = sql`(${sql.raw(a)}."Cod_barrras" ILIKE ${like} OR ${sql.raw(a)}.codigo ILIKE ${like})`;
    const usu = sql`(u.nombre ILIKE ${like} OR u.apellidos ILIKE ${like})`;
    if (campo === "producto") return sql`AND ${prod}`;
    if (campo === "codigo") return sql`AND ${cod}`;
    if (campo === "usuario") return sql`AND ${usu}`;
    if (campo === "todo") return sql`AND (${prod} OR ${cod} OR ${usu}${extra.length ? sql` OR ${sql.join(extra, sql` OR `)}` : sql``})`;
    return sql`AND FALSE`;
  };
  try {
    const cs = await filas(sql`SELECT COALESCE(c.fecha_factura, (c.created_at - interval '4 hours')::date) AS f, p."Nombre_comercial" AS nombre, p."Precio_venta" AS pv, dc.cantidad, dc.precio_unitario,
        COALESCE(c.nro_factura,'') AS nro, COALESCE(u.nombre,'') AS un, COALESCE(u.apellidos,'') AS ua, COALESCE(lm.fecha_vencimiento::text,'') AS venc
      FROM detalle_compras dc JOIN compras c ON c.id=dc.id_compra JOIN productos p ON p.id=dc.id_producto LEFT JOIN usuarios u ON u.id=c.id_usuario
      LEFT JOIN lotes_medicamentos lm ON lm.id=dc.id_lote
      WHERE dc.activo AND c.estado='ACTIVO' AND DATE(COALESCE(c.fecha_factura, c.created_at - interval '4 hours')) BETWEEN ${inicio}::date AND ${fin}::date
      ${campo === "documento" ? sql`AND c.nro_factura ILIKE ${like}` : pf("p", [sql`c.nro_factura ILIKE ${like}`])} ORDER BY 1 LIMIT 500`);
    for (const c of cs) out.push({ ts: +new Date(c.f), fecha: fmt(c.f), producto: c.nombre ?? "", tipo: "Compra", descripcion: "Compra" + (c.nro ? " - " + c.nro : ""), entrada: N(c.cantidad), salida: 0, precio_compra: N(c.precio_unitario), precio_venta: N(c.pv), vencimiento: c.venc, usuario: `${c.un} ${c.ua}`.trim() });
  } catch (e) { warnings.push("Compras: " + (e as Error).message); }
  try {
    const vs = await filas(sql`SELECT COALESCE(f.fecha_emision, f.fecha) - interval '4 hours' AS fm, p."Nombre_comercial" AS nombre, p."Precio_compra" AS pc, p."Precio_venta" AS pv, df.cantidad,
        COALESCE(f.numero_factura, 'F-' || f.id) AS nf, COALESCE(u.nombre,'') AS un, COALESCE(u.apellidos,'') AS ua,
        COALESCE(df.fecha_vencimiento::text,'') AS venc
      FROM detalle_factura df JOIN facturas f ON f.id=df.id_factura JOIN productos p ON p.id=df.id_producto LEFT JOIN usuarios u ON u.id=f.id_usuario
      WHERE COALESCE(f.fecha_emision, f.fecha) - interval '4 hours' BETWEEN ${inicio + " 00:00:00"}::timestamp AND ${fin + " 23:59:59"}::timestamp AND COALESCE(f.estado,'')<>'ANULADA'
      ${campo === "documento" ? sql`AND f.numero_factura ILIKE ${like}` : campo === "lote" ? sql`AND df.numero_lote ILIKE ${like}` : pf("p", [sql`f.numero_factura ILIKE ${like}`, sql`df.numero_lote ILIKE ${like}`])} ORDER BY 1 LIMIT 1000`);
    for (const v of vs) out.push({ ts: +new Date(v.fm), fecha: fmt(v.fm), producto: v.nombre ?? "", tipo: "Venta", descripcion: "Venta - " + v.nf, entrada: 0, salida: N(v.cantidad), precio_compra: N(v.pc), precio_venta: N(v.pv), vencimiento: v.venc, usuario: `${v.un} ${v.ua}`.trim() });
  } catch (e) { warnings.push("Ventas: " + (e as Error).message); }
  try {
    const campoMov = campo === "documento" ? sql`AND m.documento_referencia ILIKE ${like}` : campo === "lote" ? sql`AND m.numero_lote ILIKE ${like}` : pf("p", [sql`m.documento_referencia ILIKE ${like}`, sql`m.numero_lote ILIKE ${like}`]);
    const ms = await filas(sql`SELECT m.created_at - interval '4 hours' AS created_at, m.tipo, m.motivo, m.observacion, m.cantidad, m.costo_unitario, p."Nombre_comercial" AS nombre, p."Precio_venta" AS pv,
        COALESCE(m.fecha_vencimiento_lote::text, lm.fecha_vencimiento::text, '') AS venc, TRIM(COALESCE(u.nombre,'') || ' ' || COALESCE(u.apellidos,'')) AS usr
      FROM movimientos_inventario m LEFT JOIN productos p ON p.id=m.id_producto LEFT JOIN usuarios u ON u.id=m.id_usuario LEFT JOIN lotes_medicamentos lm ON lm.id=m.id_lote
      WHERE m.created_at - interval '4 hours' BETWEEN ${inicio + " 00:00:00"}::timestamp AND ${fin + " 23:59:59"}::timestamp
      AND (m.motivo IS NULL OR m.motivo NOT LIKE 'Compra%') AND upper(COALESCE(m.subtipo,'')) NOT IN ('ANULACION_VENTA', 'ANULACION_COMPRA') AND NOT ${VENTA_FACTURADA} ${campoMov} ORDER BY m.created_at, m.id LIMIT 2000`);
    for (const m of ms) out.push({ ts: +new Date(m.created_at), fecha: fmt(m.created_at), producto: m.nombre ?? "", tipo: m.motivo ?? m.tipo,
      descripcion: m.observacion || (m.motivo ? m.motivo.charAt(0) + m.motivo.slice(1).toLowerCase() : "") || (m.tipo === "INGRESO" ? "Ingreso manual" : "Salida manual"),
      entrada: m.tipo === "INGRESO" ? N(m.cantidad) : 0, salida: m.tipo === "SALIDA" ? N(m.cantidad) : 0, precio_compra: N(m.costo_unitario), precio_venta: N(m.pv), vencimiento: m.venc, usuario: m.usr });
  } catch (e) { warnings.push("Movimientos manuales: " + (e as Error).message); }
  out.sort((a, b) => a.ts - b.ts);
  let ent = 0, sal = 0; const sp: Record<string, number> = {};
  // Saldo inicial = stock actual menos lo movido desde el inicio. Con filtro por documento, lote o usuario el saldo es solo el de lo filtrado.
  if (!codigo || ["todo", "producto", "codigo"].includes(campo)) {
    const ini = await filas(sql`SELECT p."Nombre_comercial" AS nombre, COALESCE(s.stock_total,0) - COALESCE(m.neto,0) AS saldo
      FROM productos p LEFT JOIN ${STOCK_POR_PRODUCTO} s ON s.id_producto=p.id
      LEFT JOIN (SELECT id_producto, SUM(CASE WHEN tipo='INGRESO' THEN cantidad ELSE -cantidad END) AS neto FROM movimientos_inventario
        WHERE DATE(created_at - interval '4 hours') >= ${inicio}::date GROUP BY 1) m ON m.id_producto=p.id`);
    for (const x of ini) sp[String(x.nombre)] = N(x.saldo);
  }
  const movimientos = out.map(({ ts: _ts, ...f }) => { void _ts; ent += f.entrada; sal += f.salida; sp[f.producto] = (sp[f.producto] ?? 0) + f.entrada - f.salida; return { ...f, saldo: sp[f.producto] }; });
  return { movimientos, entradas: ent, salidas: sal, saldo: ent - sal, warnings };
}
