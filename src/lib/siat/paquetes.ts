/** Contingencia: paquetes (codigoEmision=2, recepcionPaqueteFactura) y masiva (codigoEmision=3). Port de PaqueteService/MasivaService. */
import { and, desc, eq, inArray, isNull, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import { facturas, siatEventos, siatFacturas, siatPaquetes } from "@/db/schema";
import { recepcionPaquete, validacionRecepcion } from "./operaciones-soap";
import { obtenerConfiguracionCompleta } from "./credenciales";
import { crearTarGz } from "./tar";
import { resolverEstado } from "./estado-recepcion";
import { esTimeout, mensajesSiat, textoMensajes, sha256 } from "./soap";
import { ambienteActivo, siatParams } from "./config";
import { generarCuf } from "./cuf";
import { generarXmlFactura } from "./xml-factura";
import { cargarFactura, configXml } from "./factura-datos";
import { filaConfig } from "./credenciales";
import { registrarAuditoria } from "@/lib/audit";

export const MAX_POR_PAQUETE = 500;
const j = (v: unknown) => JSON.parse(JSON.stringify(v ?? null));

/** Solo cuenta como enviable la fila cuya factura existe y no está anulada: una huérfana dejaba el aviso de "pendientes" para siempre. */
export const vigente = sql`EXISTS (SELECT 1 FROM facturas f WHERE f.id = siat_facturas.id_factura AND coalesce(f.estado, '') <> 'ANULADA')`;

/** Facturas en contingencia (emitidas fuera de línea) sin paquete. */
export async function pendientes(sector?: number, pv?: number) {
  const conds = [eq(siatFacturas.codigoEmision, 2), eq(siatFacturas.estadoGeneral, "pendiente"), isNull(siatFacturas.paqueteId), vigente];
  if (sector) conds.push(eq(siatFacturas.codigoDocumentoSector, sector));
  if (pv !== undefined) conds.push(eq(siatFacturas.codigoPuntoVenta, pv));
  return db.select().from(siatFacturas).where(and(...conds)).orderBy(siatFacturas.id);
}

export async function generarPaquete(p: { idEvento: number; sector?: number; pv?: number; cafc?: string; idUsuario?: number | null; req?: Request }) {
  const [ev] = await db.select().from(siatEventos).where(eq(siatEventos.id, p.idEvento)).limit(1);
  if (!ev) return { success: false as const, error: "Evento no encontrado" };
  if (!ev.codigoRecepcion) return { success: false as const, error: "El evento no tiene código de recepción del SIN (regístrelo primero)" };
  const sector = p.sector ?? 1, pv = p.pv ?? 0;
  const pend = (await pendientes(sector, pv)).slice(0, MAX_POR_PAQUETE);
  if (!pend.length) return { success: false as const, error: "No hay facturas fuera de línea pendientes para este sector/punto de venta" };
  const cfg = await obtenerConfiguracionCompleta(pv);
  if (!cfg) return { success: false as const, error: "Sin CUIS/CUFD" };
  const cafc = p.cafc ?? siatParams.cafc(sector);
  // El CAFC solo corresponde a la contingencia con talonario (eventos 5, 6 y 7); en 1-4 las facturas digitales offline van sin CAFC
  if (!cafc && [5, 6, 7].includes(ev.codigoEvento)) return { success: false as const, error: "Falta el CAFC del sector (SIAT_CAFC_VALOR_SECTOR1 / SECTOR35)" };
  const tar = crearTarGz(pend.map((s) => ({ nombre: `${s.cuf}.xml`, contenido: s.xmlGenerado ?? "" })));
  const [paq] = await db.insert(siatPaquetes).values({ idEvento: ev.id, cantidadFacturas: pend.length, hashPaquete: sha256(tar), cufdPaquete: ev.cufdEvento, cuisPaquete: cfg.cuis,
    codigoDocumentoSector: sector, tipoFacturaDocumento: 1, codigoPuntoVenta: pv, cafc, codigoRecepcionEventoSiat: ev.codigoRecepcion, estadoPaquete: "pendiente", estadoEnvio: "pendiente",
    usuarioId: p.idUsuario ?? null }).returning();
  await db.update(siatFacturas).set({ paqueteId: paq.id, idEvento: ev.id, cafc, updatedAt: new Date() }).where(inArray(siatFacturas.id, pend.map((x) => x.id)));
  await registrarAuditoria({ idUsuario: p.idUsuario, modulo: "siat", tabla: "siat_paquetes", registroId: paq.id, accion: "GENERAR_PAQUETE", despues: { cantidad: pend.length, evento: ev.id }, req: p.req });
  return { success: true as const, id_paquete: paq.id, cantidad: pend.length };
}

async function facturasDelPaquete(id: number) {
  return db.select().from(siatFacturas).where(eq(siatFacturas.paqueteId, id)).orderBy(siatFacturas.id);
}

export async function enviarPaquete(id: number, o: { idUsuario?: number | null; req?: Request } = {}) {
  const [paq] = await db.select().from(siatPaquetes).where(eq(siatPaquetes.id, id)).limit(1);
  if (!paq) return { success: false as const, error: "Paquete no encontrado" };
  if (paq.estadoPaquete === "anulado") return { success: false as const, error: "El paquete está inactivo" };
  if (paq.codigoRecepcion && paq.estadoPaquete !== "rechazado") return validarPaquete(id, o);
  const items = await facturasDelPaquete(id);
  if (!items.length) return { success: false as const, error: "El paquete no tiene facturas" };
  const cfg = await obtenerConfiguracionCompleta(paq.codigoPuntoVenta ?? 0);
  if (!cfg) return { success: false as const, error: "Sin CUIS/CUFD" };
  const tar = crearTarGz(items.map((s) => ({ nombre: `${s.cuf}.xml`, contenido: s.xmlGenerado ?? "" })));
  const sector = paq.codigoDocumentoSector ?? 1;
  const base = { nit: cfg.nit, cuis: paq.cuisPaquete ?? cfg.cuis, cufd: paq.cufdPaquete ?? cfg.cufd, codigoSucursal: cfg.codigoSucursal, codigoPuntoVenta: paq.codigoPuntoVenta ?? 0,
    codigoDocumentoSector: sector, codigoEmision: siatParams.codigoEmisionPaquete(), tipoFacturaDocumento: paq.tipoFacturaDocumento ?? 1, codigoModalidad: cfg.codigoModalidad };
  await db.update(siatPaquetes).set({ estadoEnvio: "enviando", fechaEnvio: new Date(), fechaUltimoEnvio: new Date(), intentosEnvio: (paq.intentosEnvio ?? 0) + 1, updatedAt: new Date() }).where(eq(siatPaquetes.id, id));
  try {
    const { respuesta: r, hash } = await recepcionPaquete(base, tar, { cantidadFacturas: items.length, codigoEvento: paq.codigoRecepcionEventoSiat, cafc: paq.cafc });
    const ok = r?.transaccion === true && !!r?.codigoRecepcion;
    await db.update(siatPaquetes).set({ hashPaquete: hash, codigoRecepcion: ok ? String(r.codigoRecepcion) : null, estadoPaquete: ok ? "enviado" : "rechazado", estadoEnvio: ok ? "verificando" : "error",
      respuestaSiat: j(r), mensajeError: ok ? null : textoMensajes(r), fechaRespuesta: new Date(), updatedAt: new Date() }).where(eq(siatPaquetes.id, id));
    await registrarAuditoria({ idUsuario: o.idUsuario, modulo: "siat", tabla: "siat_paquetes", registroId: id, accion: "ENVIAR_PAQUETE", despues: { ok, codigoRecepcion: r?.codigoRecepcion }, req: o.req });
    if (!ok) return { success: false as const, error: textoMensajes(r) || "El SIN rechazó el paquete" };
    return validarPaquete(id, o);
  } catch (e) {
    const t = esTimeout(e);
    await db.update(siatPaquetes).set({ estadoEnvio: t ? "timeout" : "error", ultimoTimeout: t ? new Date() : null, mensajeError: (e as Error).message, proximoReintento: new Date(Date.now() + 5 * 60_000), updatedAt: new Date() }).where(eq(siatPaquetes.id, id));
    return { success: false as const, error: (e as Error).message };
  }
}

/** Consulta validacionRecepcionPaqueteFactura/MasivaFactura y propaga el resultado a las facturas. */
export async function validarPaquete(id: number, o: { idUsuario?: number | null; req?: Request; masiva?: boolean } = {}) {
  const [paq] = await db.select().from(siatPaquetes).where(eq(siatPaquetes.id, id)).limit(1);
  if (!paq?.codigoRecepcion) return { success: false as const, error: "El paquete no tiene código de recepción" };
  const cfg = await obtenerConfiguracionCompleta(paq.codigoPuntoVenta ?? 0);
  if (!cfg) return { success: false as const, error: "Sin CUIS/CUFD" };
  // Los lotes masivos anteriores no llevan notas="masiva": se reconocen porque no tienen evento de contingencia
  const masiva = o.masiva ?? (paq.notas === "masiva" || (!paq.idEvento && !paq.codigoRecepcionEventoSiat));
  const base = { nit: cfg.nit, cuis: paq.cuisPaquete ?? cfg.cuis, cufd: paq.cufdPaquete ?? cfg.cufd, codigoSucursal: cfg.codigoSucursal, codigoPuntoVenta: paq.codigoPuntoVenta ?? 0,
    codigoDocumentoSector: paq.codigoDocumentoSector ?? 1, codigoEmision: masiva ? siatParams.codigoEmisionMasiva() : siatParams.codigoEmisionPaquete(), tipoFacturaDocumento: paq.tipoFacturaDocumento ?? 1, codigoModalidad: cfg.codigoModalidad };
  let r: any;
  try { r = await validacionRecepcion(base, paq.codigoRecepcion, masiva); }
  catch (e) { return { success: false as const, error: (e as Error).message, pendiente: true }; }
  const est = resolverEstado(r);
  const items = await facturasDelPaquete(id);
  const ids = items.map((x) => x.idFactura);
  if (est === "pendiente" || est === "desconocido") {
    await db.update(siatPaquetes).set({ estadoPaquete: "enviado", estadoEnvio: "verificando", ultimaVerificacion: new Date(), numeroIntento: (paq.numeroIntento ?? 0) + 1, respuestaSiat: j(r), updatedAt: new Date() }).where(eq(siatPaquetes.id, id));
    return { success: true as const, estado: est, pendiente: true, mensaje: "SIAT aún procesa el paquete (901)" };
  }
  const validado = est === "validado";
  const rechazos = mensajesSiat(r);
  await db.update(siatPaquetes).set({ estadoPaquete: validado ? "validado" : est, estadoEnvio: validado ? "completado" : "error_definitivo", respuestaSiat: j(r), detalleRechazo: validado ? null : j(rechazos),
    mensajeError: validado ? null : textoMensajes(r), cantidadProcesadas: items.length, cantidadExitosas: validado ? items.length : 0, cantidadRechazadas: validado ? 0 : items.length,
    ultimaVerificacion: new Date(), fechaRespuesta: new Date(), updatedAt: new Date() }).where(eq(siatPaquetes.id, id));
  if (ids.length) {
    await db.update(facturas).set(validado ? { estado: "EMITIDA", estadoSiat: "VALIDADA", codigoRecepcion: paq.codigoRecepcion, updatedAt: new Date() }
      : { estado: est === "observado" ? "OBSERVADA" : "PENDIENTE_SIAT", estadoSiat: est === "observado" ? "OBSERVADA" : "RECHAZADA", updatedAt: new Date() }).where(inArray(facturas.id, ids));
    await db.update(siatFacturas).set(validado ? { estadoSiat: "VALIDADA", estadoGeneral: "completada", numeroRecepcion: paq.codigoRecepcion, reintentable: false, updatedAt: new Date() }
      : { estadoSiat: est === "observado" ? "OBSERVADA" : "RECHAZADA", estadoGeneral: "error", mensajeError: textoMensajes(r), reintentable: true, paqueteId: null, updatedAt: new Date() }).where(inArray(siatFacturas.idFactura, ids));
  }
  await registrarAuditoria({ idUsuario: o.idUsuario, modulo: "siat", tabla: "siat_paquetes", registroId: id, accion: "VALIDAR_PAQUETE", despues: { estado: est }, req: o.req });
  return { success: validado, estado: est, error: validado ? undefined : textoMensajes(r) || `Paquete ${est}` };
}

/** El paquete no se borra: queda en estado "anulado" (inactivo) y sus facturas vuelven a estar pendientes. */
export async function inactivarPaquete(id: number, idUsuario?: number | null) {
  const [paq] = await db.select().from(siatPaquetes).where(eq(siatPaquetes.id, id)).limit(1);
  if (!paq) return { success: false, error: "Paquete no encontrado" };
  if (paq.estadoPaquete === "validado") return { success: false, error: "No se puede inactivar un paquete validado" };
  if (paq.estadoPaquete === "anulado") return { success: true };
  await db.update(siatFacturas).set({ paqueteId: null, updatedAt: new Date() }).where(eq(siatFacturas.paqueteId, id));
  await db.update(siatPaquetes).set({ estadoPaquete: "anulado", estadoEnvio: "anulado", updatedAt: new Date() }).where(eq(siatPaquetes.id, id));
  await registrarAuditoria({ idUsuario, modulo: "siat", tabla: "siat_paquetes", registroId: id, accion: "INACTIVAR_PAQUETE", antes: paq });
  return { success: true };
}
export const listarPaquetes = (limit = 100) => db.select().from(siatPaquetes).where(ne(siatPaquetes.estadoPaquete, "anulado")).orderBy(desc(siatPaquetes.id)).limit(limit);
export const facturasPaquete = facturasDelPaquete;

/** Facturas de emisión masiva que se pueden (re)enviar: no incluye las de un lote ya recibido por el SIN o enviándose. */
export async function pendientesMasiva(): Promise<Record<string, any>[]> {
  const r: any = await db.execute(sql`SELECT sf.* FROM siat_facturas sf LEFT JOIN siat_paquetes p ON p.id = sf.paquete_id
    WHERE sf.codigo_emision = 3 AND sf.estado_general = 'pendiente'
      AND (p.id IS NULL OR NOT (p.estado_paquete = 'enviado' OR (p.estado_envio = 'enviando' AND p.updated_at > now() - interval '10 minutes')))
    ORDER BY sf.id DESC LIMIT ${MAX_POR_PAQUETE}`);
  return r?.rows ?? r;
}

/** Emisión masiva (codigoEmision=3): regenera CUF (tipoEmision=3) y XML de facturas pendientes y las envía en un solo archivo. */
export async function enviarMasiva(idsFactura: number[], o: { sector?: number; pv?: number; idUsuario?: number | null; req?: Request } = {}) {
  const sector = o.sector ?? 1, pv = o.pv ?? 0;
  if (!idsFactura.length) return { success: false as const, error: "Sin facturas" };
  if (idsFactura.length > MAX_POR_PAQUETE) return { success: false as const, error: `Máximo ${MAX_POR_PAQUETE} facturas por envío masivo` };
  const cfg = await obtenerConfiguracionCompleta(pv); const fila = await filaConfig(pv);
  if (!cfg || !fila) return { success: false as const, error: "Sin CUIS/CUFD" };
  // Solo facturas pendientes: regenerar el CUF de una ya validada o en un lote en curso la duplicaría ante el SIN
  const libres = new Set((await pendientesMasiva()).map((x) => Number(x.id_factura)));
  if (idsFactura.some((id) => !libres.has(id))) return { success: false as const, error: "Hay facturas que ya no están pendientes de emisión masiva; pulse Refrescar" };
  const archivos: { nombre: string; contenido: string }[] = [];
  const fecha = new Date(); fecha.setMilliseconds(0);
  for (const id of idsFactura) {
    const d = await cargarFactura(id); if (!d) continue;
    const num = d.xml.numeroSiat ?? id;
    const cuf = generarCuf({ nit: cfg.nit, fecha, sucursal: cfg.codigoSucursal, modalidad: cfg.codigoModalidad, tipoEmision: 3, tipoFactura: 1, tipoDocumentoSector: sector, numeroFactura: num, puntoVenta: pv, codigoControlCufd: cfg.codigoControlCufd });
    const xml = generarXmlFactura(d.xml, { config: configXml(fila), cuf, cufd: cfg.cufd, fechaEmision: fecha, codigoDocumentoSector: sector, pvEfectivo: pv, codigoEmision: 3, cafc: null });
    archivos.push({ nombre: `${cuf}.xml`, contenido: xml });
    await db.update(facturas).set({ cuf, cufd: cfg.cufd, codigoEmisionSiat: 3, updatedAt: new Date() }).where(eq(facturas.id, id));
    await db.insert(siatFacturas).values({ idFactura: id, cuf, cufSinDigito: cuf.slice(0, 63), xmlGenerado: xml, xmlHash: sha256(xml), cuisUsado: cfg.cuis, cufdUsado: cfg.cufd, codigoAmbienteUsado: ambienteActivo(),
      codigoDocumentoSector: sector, codigoPuntoVenta: pv, codigoEmision: 3, estadoGeneral: "pendiente" }).onConflictDoUpdate({ target: siatFacturas.idFactura,
      set: { cuf, cufSinDigito: cuf.slice(0, 63), xmlGenerado: xml, xmlHash: sha256(xml), codigoEmision: 3, estadoGeneral: "pendiente", updatedAt: new Date() } });
  }
  const tar = crearTarGz(archivos);
  const [paq] = await db.insert(siatPaquetes).values({ cantidadFacturas: archivos.length, hashPaquete: sha256(tar), cufdPaquete: cfg.cufd, cuisPaquete: cfg.cuis, codigoDocumentoSector: sector, codigoPuntoVenta: pv,
    estadoPaquete: "pendiente", estadoEnvio: "enviando", notas: "masiva", fechaEnvio: new Date(), usuarioId: o.idUsuario ?? null }).returning();
  await db.update(siatFacturas).set({ paqueteId: paq.id, updatedAt: new Date() }).where(inArray(siatFacturas.idFactura, idsFactura));
  try {
    const { respuesta: r } = await recepcionPaquete({ nit: cfg.nit, cuis: cfg.cuis, cufd: cfg.cufd, codigoSucursal: cfg.codigoSucursal, codigoPuntoVenta: pv, codigoDocumentoSector: sector,
      codigoEmision: siatParams.codigoEmisionMasiva(), tipoFacturaDocumento: 1, codigoModalidad: cfg.codigoModalidad }, tar, { cantidadFacturas: archivos.length, masiva: true });
    const ok = r?.transaccion === true && !!r?.codigoRecepcion;
    await db.update(siatPaquetes).set({ codigoRecepcion: ok ? String(r.codigoRecepcion) : null, estadoPaquete: ok ? "enviado" : "rechazado", estadoEnvio: ok ? "verificando" : "error",
      respuestaSiat: j(r), mensajeError: ok ? null : textoMensajes(r), fechaRespuesta: new Date(), updatedAt: new Date() }).where(eq(siatPaquetes.id, paq.id));
    await registrarAuditoria({ idUsuario: o.idUsuario, modulo: "siat", tabla: "siat_paquetes", registroId: paq.id, accion: "ENVIAR_MASIVA", despues: { ok, cantidad: archivos.length }, req: o.req });
    if (!ok) return { success: false as const, error: textoMensajes(r) || "El SIN rechazó la emisión masiva", id_paquete: paq.id };
    return { ...(await validarPaquete(paq.id, { ...o, masiva: true })), id_paquete: paq.id };
  } catch (e) {
    await db.update(siatPaquetes).set({ estadoEnvio: "error", mensajeError: (e as Error).message, updatedAt: new Date() }).where(eq(siatPaquetes.id, paq.id));
    return { success: false as const, error: (e as Error).message, id_paquete: paq.id };
  }
}
