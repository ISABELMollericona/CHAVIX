/** Port de SiatSincronizacionService: catálogos paramétricos → sin_catalogos, actividades, productos/servicios, leyendas. */
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { sinCatalogos, siatActividades, siatProductosServicios } from "@/db/schema";
import { sincronizar } from "./operaciones-soap";
import { lista, textoMensajes } from "./soap";
import { obtenerConfiguracionCompleta } from "./credenciales";
import { registrarAuditoria } from "@/lib/audit";

export const CATALOGOS: Record<string, string> = {
  tipo_documento: "sincronizarParametricaTipoDocumentoIdentidad",
  sector_documento: "sincronizarParametricaTipoDocumentoSector",
  tipo_factura: "sincronizarParametricaTiposFactura",
  metodo_pago: "sincronizarParametricaTipoMetodoPago",
  moneda: "sincronizarParametricaTipoMoneda",
  unidad_medida: "sincronizarParametricaUnidadMedida",
  motivo_anulacion: "sincronizarParametricaMotivoAnulacion",
  evento: "sincronizarParametricaEventosSignificativos",
  pais: "sincronizarParametricaPaisOrigen",
  tipo_emision: "sincronizarParametricaTipoEmision",
  tipo_punto_venta: "sincronizarParametricaTipoPuntoVenta",
  tipo_habitacion: "sincronizarParametricaTipoHabitacion",
  mensajes_servicios: "sincronizarListaMensajesServicios",
};

async function ctx(pv: number) {
  const c = await obtenerConfiguracionCompleta(pv);
  if (!c) throw new Error("Sin CUIS/CUFD disponible para sincronizar");
  return { nit: c.nit, cuis: c.cuis, codigoSucursal: c.codigoSucursal, codigoPuntoVenta: c.codigoPuntoVenta };
}
const fallo = (m: string, r: any) => (r?.transaccion === false ? `${m}: ${textoMensajes(r) || "transaccion=false"}` : null);

async function upsertCat(catalogo: string, filas: { codigo: string; descripcion: string }[]) {
  for (const f of filas) {
    await db.insert(sinCatalogos).values({ catalogo, codigo: f.codigo, descripcion: f.descripcion })
      .onConflictDoUpdate({ target: [sinCatalogos.catalogo, sinCatalogos.codigo], set: { descripcion: f.descripcion, activo: true, updatedAt: new Date() } });
  }
  return filas.length;
}

export async function sincronizarCatalogo(clave: string, pv = 0): Promise<{ catalogo: string; guardados: number; error?: string }> {
  const metodo = CATALOGOS[clave];
  if (!metodo) return { catalogo: clave, guardados: 0, error: "Catálogo desconocido" };
  try {
    const r = await sincronizar(metodo, await ctx(pv));
    const e = fallo(metodo, r); if (e) return { catalogo: clave, guardados: 0, error: e };
    const filas = lista(r.listaCodigos).filter((x: any) => x?.codigoClasificador != null)
      .map((x: any) => ({ codigo: String(x.codigoClasificador), descripcion: String(x.descripcion ?? "") }));
    return { catalogo: clave, guardados: await upsertCat(clave, filas) };
  } catch (e) { return { catalogo: clave, guardados: 0, error: (e as Error).message }; }
}

export async function sincronizarActividades(pv = 0) {
  const r = await sincronizar("sincronizarActividades", await ctx(pv));
  const e = fallo("sincronizarActividades", r); if (e) throw new Error(e);
  const acts = lista(r.listaActividades);
  for (const a of acts) {
    const cod = Number(a.codigoCaeb); if (!cod) continue;
    await db.insert(siatActividades).values({ codigoActividad: cod, descripcion: String(a.descripcion ?? ""), activa: true })
      .onConflictDoUpdate({ target: siatActividades.codigoActividad, set: { descripcion: String(a.descripcion ?? ""), updatedAt: new Date() } });
    await upsertCat("actividades", [{ codigo: String(cod), descripcion: String(a.descripcion ?? "") }]);
  }
  return acts.length;
}

export async function sincronizarLeyendas(pv = 0) {
  const r = await sincronizar("sincronizarListaLeyendasFactura", await ctx(pv));
  const e = fallo("sincronizarListaLeyendasFactura", r); if (e) throw new Error(e);
  const filas = lista(r.listaLeyendas).map((l: any, i: number) => ({ codigo: `${l.codigoActividad ?? "0"}-${i}`, descripcion: String(l.descripcionLeyenda ?? "") }));
  await db.update(sinCatalogos).set({ activo: false, updatedAt: new Date() }).where(sql`${sinCatalogos.catalogo} = 'leyendas'`);
  return upsertCat("leyendas", filas);
}

export async function sincronizarProductosServicios(pv = 0) {
  const r = await sincronizar("sincronizarListaProductosServicios", await ctx(pv));
  const e = fallo("sincronizarListaProductosServicios", r); if (e) throw new Error(e);
  const prods = lista(r.listaCodigos);
  for (const p of prods) {
    const cod = String(p.codigoProducto ?? ""); if (!cod) continue;
    await db.insert(siatProductosServicios).values({ codigoActividad: String(p.codigoActividad ?? ""), codigoProducto: cod, descripcionProducto: String(p.descripcionProducto ?? ""), nandinas: p.nandina ?? null })
      .onConflictDoUpdate({ target: siatProductosServicios.codigoProducto, set: { descripcionProducto: String(p.descripcionProducto ?? ""), updatedAt: new Date() } });
  }
  return prods.length;
}

/** Sincroniza todo (fechaHora + paramétricas + actividades + leyendas + productos). */
export async function sincronizarTodo(pv = 0, idUsuario?: number | null) {
  const resultados: Record<string, unknown> = {};
  try { const r = await sincronizar("sincronizarFechaHora", await ctx(pv)); resultados.fecha_hora = r.fechaHora ?? r.transaccion ?? null; } catch (e) { resultados.fecha_hora = { error: (e as Error).message }; }
  for (const k of Object.keys(CATALOGOS)) resultados[k] = await sincronizarCatalogo(k, pv);
  for (const [k, fn] of [["actividades", sincronizarActividades], ["leyendas", sincronizarLeyendas], ["productos_servicios", sincronizarProductosServicios]] as const) {
    try { resultados[k] = await fn(pv); } catch (e) { resultados[k] = { error: (e as Error).message }; }
  }
  await registrarAuditoria({ idUsuario, modulo: "siat", tabla: "sin_catalogos", accion: "SINCRONIZAR", despues: resultados });
  return resultados;
}
