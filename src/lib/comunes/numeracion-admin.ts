import { eq } from "drizzle-orm";
import { db } from "@/db";
import { configuraciones } from "@/db/schema";
import { q, sql } from "@/lib/siat/db";
import { ambienteActivo } from "@/lib/siat/config";
import { clave, formatear, numeroDe, ultimo } from "@/lib/siat/numeracion";

// Port de NumeracionFacturaService (renumeración) + NumeracionAdminController. Panel oculto: solo admin + acceso avanzado.
export const FRASE = "RENUMERAR";
export const ESTADOS_RENUMERABLES = ["", "PENDIENTE", "PENDIENTE_SIAT", "RECHAZADA", "ERROR_CONEXION", "SOAP_ERROR", "ERROR", "OBSERVADA"];
const CLAVE_HIST = "siat_renumeracion_historial";

export function motivoBloqueoRenumerar(nf: string | null, estado: string | null, estadoSiat: string | null, estadoReg?: string | null): string | null {
  if (numeroDe(nf) === null) return "No es una factura SIAT (nota de venta o documento sin número del contador).";
  if ((estado ?? "").toUpperCase() === "ANULADA" || (estadoSiat ?? "").toUpperCase() === "ANULADA") return "Factura anulada.";
  for (const e0 of [estadoSiat, estadoReg]) {
    const e = (e0 ?? "").trim().toUpperCase();
    if (!ESTADOS_RENUMERABLES.includes(e)) return `El SIN ya la procesó o está en contingencia/paquete (estado ${e}): su número ya fue declarado.`;
  }
  return null;
}

async function leerCfg(k: string, d: string) {
  const [c] = await db.select({ v: configuraciones.valor }).from(configuraciones).where(eq(configuraciones.clave, k));
  return c?.v ?? d;
}
async function ponerCfg(k: string, v: string, grupo: string, desc: string) {
  await q(sql`INSERT INTO configuraciones (clave, valor, tipo, grupo, descripcion, created_at, updated_at) VALUES (${k}, ${v}, 'string', ${grupo}, ${desc}, now(), now())
              ON CONFLICT (clave) DO UPDATE SET valor = EXCLUDED.valor, updated_at = now()`);
}
export async function historialRenumeracion(limite = 50) {
  try { const h = JSON.parse(await leerCfg(CLAVE_HIST, "[]")); return Array.isArray(h) ? h.reverse().slice(0, limite) : []; } catch { return []; }
}

/** Facturas SIAT (F-…) del ambiente activo: las enviadas a ese ambiente o las que aún no tienen registro SIAT. */
const enAmbiente = (amb: number) => sql`(EXISTS (SELECT 1 FROM siat_facturas s WHERE s.id_factura = f.id AND s.codigo_ambiente_usado = ${amb})
  OR NOT EXISTS (SELECT 1 FROM siat_facturas s WHERE s.id_factura = f.id))`;

async function mayorUsadoAmb(amb: number) {
  const r = await q<{ m: string | null }>(sql`SELECT MAX(regexp_replace(f.numero_factura, '[^0-9]', '', 'g')::bigint)::text AS m FROM facturas f WHERE f.numero_factura ~ '^F-[0-9]+$' AND ${enAmbiente(amb)}`);
  return Number(r[0]?.m ?? 0);
}

export type Filtros = { q?: string; estado?: string; estado_siat?: string; desde?: string; hasta?: string; tipo?: string; solo_editables?: boolean; pagina: number; por_pagina: number };

export async function datos(f: Filtros) {
  const amb = ambienteActivo();
  const w = [sql`${enAmbiente(amb)}`];
  if (f.q) {
    const t = f.q.trim();
    const num = /^\d+$/.test(t) ? sql` OR f.id = ${Number(t)}` : sql``;
    w.push(sql`(f.numero_factura ILIKE ${"%" + t + "%"} OR f.cuf ILIKE ${t + "%"} OR EXISTS (SELECT 1 FROM clientes c WHERE c.id = f.id_cliente AND (c.nombre ILIKE ${"%" + t + "%"} OR c.nit_ci ILIKE ${t + "%"}))${num})`);
  }
  if (f.estado) w.push(sql`f.estado = ${f.estado}`);
  if (f.estado_siat) w.push(f.estado_siat === "NULO" ? sql`f.estado_siat IS NULL` : sql`f.estado_siat = ${f.estado_siat}`);
  if (f.desde) w.push(sql`f.fecha::date >= ${f.desde}::date`);
  if (f.hasta) w.push(sql`f.fecha::date <= ${f.hasta}::date`);
  if (f.tipo === "factura") w.push(sql`f.numero_factura LIKE 'F-%'`);
  if (f.tipo === "nota") w.push(sql`(f.numero_factura IS NULL OR f.numero_factura NOT LIKE 'F-%')`);
  if (f.solo_editables) {
    const lista = ESTADOS_RENUMERABLES.filter((e) => e !== "");
    w.push(sql`(f.numero_factura LIKE 'F-%' AND f.estado <> 'ANULADA' AND (f.estado_siat IS NULL OR f.estado_siat IN (${sql.join(lista.map((e) => sql`${e}`), sql`, `)})))`);
  }
  const where = sql.join(w, sql` AND `);
  const [{ n }] = await q<{ n: string }>(sql`SELECT count(*)::text AS n FROM facturas f WHERE ${where}`);
  const total = Number(n);
  const paginas = Math.max(1, Math.ceil(total / f.por_pagina));
  const filas = await q<Record<string, any>>(sql`SELECT f.id, f.numero_factura, f.fecha, f.total, f.estado, f.estado_siat, f.codigo_recepcion, c.nombre AS cliente, sf.estado_siat AS reg_estado
    FROM facturas f LEFT JOIN clientes c ON c.id = f.id_cliente LEFT JOIN siat_facturas sf ON sf.id_factura = f.id
    WHERE ${where} ORDER BY f.id DESC LIMIT ${f.por_pagina} OFFSET ${(f.pagina - 1) * f.por_pagina}`);
  return {
    success: true, total, pagina: f.pagina, paginas, ambiente: amb,
    filas: filas.map((r) => {
      const motivo = motivoBloqueoRenumerar(r.numero_factura, r.estado, r.estado_siat, r.reg_estado);
      return { id: Number(r.id), numero: r.numero_factura, numero_siat: numeroDe(r.numero_factura), fecha: r.fecha ? String(r.fecha) : "", cliente: r.cliente ?? null,
        total: Number(r.total ?? 0), estado: r.estado, estado_siat: r.estado_siat, editable: motivo === null, motivo };
    }),
    contador: { ultimo: await ultimo(amb), proximo: (await ultimo(amb)) + 1 },
    historial: await historialRenumeracion(15),
  };
}

export async function detalle(id: number) {
  const [f] = await q<Record<string, any>>(sql`SELECT f.*, c.nombre AS c_nombre, c.nit_ci AS c_doc, c.tipo_documento AS c_tipo, u.nombre AS u_nombre
    FROM facturas f LEFT JOIN clientes c ON c.id = f.id_cliente LEFT JOIN usuarios u ON u.id = f.id_usuario WHERE f.id = ${id}`);
  if (!f) return null;
  const [s] = await q<Record<string, any>>(sql`SELECT * FROM siat_facturas WHERE id_factura = ${id}`);
  const lineas = await q<Record<string, any>>(sql`SELECT p.codigo, COALESCE(p."Nombre_comercial", p."Nombre_generico") AS producto, l.numero_lote, d.cantidad, d.precio_unitario, d.descuento_valor, d.descuento_tipo, d.subtotal
    FROM detalle_factura d LEFT JOIN productos p ON p.id = d.id_producto LEFT JOIN lotes_medicamentos l ON l.id = d.id_lote WHERE d.id_factura = ${id} ORDER BY d.id`).catch(() => []);
  const motivo = motivoBloqueoRenumerar(f.numero_factura, f.estado, f.estado_siat, s?.estado_siat);
  return {
    success: true,
    factura: { id: Number(f.id), numero: f.numero_factura, numero_siat: numeroDe(f.numero_factura), fecha: String(f.fecha ?? ""), estado: f.estado, estado_siat: f.estado_siat, forma_pago: f.forma_pago,
      total: Number(f.total ?? 0), descuento: { tipo: f.descuento_tipo, valor: f.descuento_valor }, sector: f.codigo_documento_sector, punto_venta: f.codigo_punto_venta,
      emision: f.codigo_emision_siat, cuf: f.cuf, recepcion: f.codigo_recepcion, usuario: f.u_nombre, motivo_anulacion: f.motivo_anulacion },
    cliente: f.c_nombre ? { nombre: f.c_nombre, documento: f.c_doc, tipo: f.c_tipo } : null,
    lineas: lineas.map((d) => ({ codigo: d.codigo, producto: d.producto, lote: d.numero_lote, cantidad: Number(d.cantidad), precio: Number(d.precio_unitario),
      descuento: `${d.descuento_valor ?? ""} ${d.descuento_tipo ?? ""}`.trim(), subtotal: Number(d.subtotal) })),
    siat: s ? { estado: s.estado_siat, general: s.estado_general, reintentable: !!s.reintentable, ambiente: s.codigo_ambiente_usado, recepcion: s.numero_recepcion, intentos: s.intentos_envio,
      error: s.mensaje_error ? String(s.mensaje_error).slice(0, 300) : null, paquete: s.paquete_id, evento: s.id_evento } : null,
    renumerable: motivo === null, motivo_bloqueo: motivo,
    renumeraciones: (await historialRenumeracion(300)).filter((h: any) => Number(h.id) === id), // eslint-disable-line @typescript-eslint/no-explicit-any
  };
}

type Res = { ok: boolean; errores: string[]; cambios: { id: number; anterior: string | null; nuevo: string }[] };

/** Renumera todo-o-nada. Con `simular` devuelve el plan sin guardar. */
export async function renumerar(asig: Record<number, number>, usuario: string, motivo: string, simular: boolean, contadorAlMayor: boolean): Promise<Res> {
  const ids = Object.keys(asig).map(Number);
  const nuevos = Object.values(asig);
  if (!ids.length) return { ok: false, errores: ["No hay facturas seleccionadas."], cambios: [] };
  if (new Set(nuevos).size !== nuevos.length) return { ok: false, errores: ["Hay números repetidos en la asignación."], cambios: [] };
  if (nuevos.some((n) => !Number.isInteger(n) || n < 1 || n > 2000000000)) return { ok: false, errores: ["Todos los números deben ser enteros entre 1 y 2.000.000.000."], cambios: [] };
  const amb = ambienteActivo();
  const errs: string[] = [];
  const cambios: Res["cambios"] = [];
  const filas = await q<Record<string, any>>(sql`SELECT f.id, f.numero_factura, f.estado, f.estado_siat, sf.estado_siat AS reg FROM facturas f LEFT JOIN siat_facturas sf ON sf.id_factura = f.id
    WHERE f.id IN (${sql.join(ids.map((i) => sql`${i}`), sql`, `)})`);
  const por = new Map(filas.map((r) => [Number(r.id), r]));
  for (const id of ids) {
    const f = por.get(id);
    if (!f) { errs.push(`Factura #${id} no encontrada.`); continue; }
    const m = motivoBloqueoRenumerar(f.numero_factura, f.estado, f.estado_siat, f.reg);
    if (m) errs.push(`Factura #${id} (${f.numero_factura}): ${m}`);
  }
  const otras = await q<{ id: string; numero_factura: string }>(sql`SELECT f.id, f.numero_factura FROM facturas f WHERE f.numero_factura ~ '^F-[0-9]+$' AND ${enAmbiente(amb)}
    AND f.id NOT IN (${sql.join(ids.map((i) => sql`${i}`), sql`, `)})`);
  const usados = new Map(otras.map((o) => [numeroDe(o.numero_factura)!, Number(o.id)]));
  for (const id of ids) if (usados.has(asig[id])) errs.push(`El número ${asig[id]} ya lo usa la factura #${usados.get(asig[id])} de este ambiente.`);
  if (errs.length) return { ok: false, errores: errs, cambios: [] };
  for (const id of ids) cambios.push({ id, anterior: por.get(id)!.numero_factura, nuevo: formatear(asig[id]) });
  if (simular) return { ok: true, errores: [], cambios };

  for (const c of cambios) await q(sql`UPDATE facturas SET numero_factura = ${c.nuevo}, updated_at = now() WHERE id = ${c.id}`);
  const max = contadorAlMayor ? await mayorUsadoAmb(amb) : Math.max(...nuevos);
  const act = await ultimo(amb);
  if (contadorAlMayor ? max !== act : max > act) await ponerCfg(clave(amb), String(max), "facturacion", `Último número de factura SIAT usado (ambiente ${amb})`);
  let h: unknown[] = [];
  try { const p = JSON.parse(await leerCfg(CLAVE_HIST, "[]")); if (Array.isArray(p)) h = p; } catch { /* vacío */ }
  const fecha = new Date().toISOString().replace("T", " ").slice(0, 19);
  for (const c of cambios) h.push({ fecha, usuario, ambiente: amb, motivo: motivo.slice(0, 200), ...c });
  await ponerCfg(CLAVE_HIST, JSON.stringify(h.slice(-300)), "facturacion", "Historial de renumeraciones manuales de facturas");
  return { ok: true, errores: [], cambios };
}

export async function idsDesde(inicio: number): Promise<number[]> {
  const amb = ambienteActivo();
  const r = await q<Record<string, any>>(sql`SELECT f.id, f.numero_factura, f.estado, f.estado_siat, sf.estado_siat AS reg FROM facturas f LEFT JOIN siat_facturas sf ON sf.id_factura = f.id
    WHERE f.id >= ${inicio} AND f.numero_factura LIKE 'F-%' AND ${enAmbiente(amb)} ORDER BY f.id LIMIT 500`);
  return r.filter((f) => motivoBloqueoRenumerar(f.numero_factura, f.estado, f.estado_siat, f.reg) === null).map((f) => Number(f.id));
}

// ── Panel «Numeración de Facturas» (menú SIAT): el contador de cada ambiente ──
const CLAVE_HIST_CONTADOR = "siat_numeracion_historial";
/** Mayor número ya usado por el ambiente. En el inactivo solo cuentan las facturas que declaran haber ido a ese ambiente. */
async function mayorContador(amb: number) {
  if (amb === ambienteActivo()) return mayorUsadoAmb(amb);
  const r = await q<{ m: string | null }>(sql`SELECT MAX(regexp_replace(f.numero_factura, '[^0-9]', '', 'g')::bigint)::text AS m FROM facturas f
    WHERE f.numero_factura ~ '^F-[0-9]+$' AND EXISTS (SELECT 1 FROM siat_facturas s WHERE s.id_factura = f.id AND s.codigo_ambiente_usado = ${amb})`);
  return Number(r[0]?.m ?? 0);
}
export async function contadores() {
  const activoAmb = ambienteActivo();
  const ambientes = [];
  for (const [amb, nombre] of [[2, "Pruebas / Piloto"], [1, "Producción"]] as const) {
    const mayor = await mayorContador(amb);
    const v = await leerCfg(clave(amb), "");
    const ult = v === "" ? mayor : Number(v);
    ambientes.push({ ambiente: amb, nombre, activo: amb === activoAmb, ultimo: ult, proximo: ult + 1, mayor_usado: mayor });
  }
  let historial: Record<string, unknown>[] = [];
  try { const h = JSON.parse(await leerCfg(CLAVE_HIST_CONTADOR, "[]")); if (Array.isArray(h)) historial = h.reverse().slice(0, 10); } catch { historial = []; }
  return { ambientes, historial };
}
export async function establecerContador(amb: number, nuevo: number, usuario: string): Promise<string[]> {
  if (amb !== 1 && amb !== 2) return ["Ambiente inválido."];
  if (!Number.isInteger(nuevo) || nuevo < 0 || nuevo > 2_000_000_000) return ["El último número debe ser un entero entre 0 y 2.000.000.000."];
  const usado = await mayorContador(amb);
  if (nuevo < usado) return [`Ya existen facturas de este ambiente hasta el número ${usado}: el último número no puede ser menor (se repetirían números).`];
  const anterior = await leerCfg(clave(amb), "");
  await ponerCfg(clave(amb), String(nuevo), "facturacion", `Último número de factura SIAT usado (ambiente ${amb})`);
  let h: unknown[] = [];
  try { const x = JSON.parse(await leerCfg(CLAVE_HIST_CONTADOR, "[]")); if (Array.isArray(x)) h = x; } catch { h = []; }
  const fecha = new Date().toLocaleString("sv-SE", { timeZone: "America/La_Paz" });
  h.push({ fecha, usuario, ambiente: amb, anterior: anterior === "" ? null : Number(anterior), nuevo });
  await ponerCfg(CLAVE_HIST_CONTADOR, JSON.stringify(h.slice(-50)), "facturacion", "Historial de cambios del contador de facturas");
  return [];
}
