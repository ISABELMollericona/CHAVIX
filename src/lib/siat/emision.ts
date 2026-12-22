/** Emisión individual de facturas (port de EmisionIndividualService + ModoEmisionService simplificado). */
import { enviarCorreoDocumento } from "./correo-documento";
import * as modo from "./modo-emision";
import { and, eq, sql as dsql } from "drizzle-orm";
import { db } from "@/db";
import { facturas, siatFacturas } from "@/db/schema";
import { ambienteActivo, siatParams } from "./config";
import { generarCuf } from "./cuf";
import { generarXmlFactura } from "./xml-factura";
import { recepcionFactura, verificacionEstado } from "./operaciones-soap";
import { obtenerConfiguracionCompleta, renovarCufd, filaConfig } from "./credenciales";
import { cargarFactura, configXml, sectorParaEmision, validarDetalleContraSector, tipoFacturaDocumento } from "./factura-datos";
import { bloqueDesdeFactura, validarBloque } from "./reglas-cliente";
import { resolverEstado } from "./estado-recepcion";
import { esTimeout, mensajesSiat, textoMensajes, sha256 } from "./soap";
import * as numeracion from "./numeracion";
import { registrarAuditoria } from "@/lib/audit";

export type ResultadoEmision = { success: boolean; error?: string; cuf?: string; codigo_recepcion?: string | null; estado_siat?: string; estado_recepcion?: string; offline?: boolean; errores?: string[] };

const j = (v: unknown) => JSON.parse(JSON.stringify(v ?? null));

async function guardarSiatFactura(idFactura: number, v: Partial<typeof siatFacturas.$inferInsert>, sumarIntento = false) {
  const base = { idFactura, ...v, updatedAt: new Date() } as typeof siatFacturas.$inferInsert;
  await db.insert(siatFacturas).values(base).onConflictDoUpdate({
    target: siatFacturas.idFactura,
    set: { ...v, ...(sumarIntento ? { intentosEnvio: dsql`coalesce(${siatFacturas.intentosEnvio},0) + 1` } : {}), updatedAt: new Date() },
  });
}

class ForzadoOffline extends Error {}

export async function emitirFactura(idFactura: number, o: { idUsuario?: number | null; sector?: number | null; pv?: number | null; req?: Request; _reintento?: boolean } = {}): Promise<ResultadoEmision> {
  const datos = await cargarFactura(idFactura);
  if (!datos) return { success: false, error: "Factura no encontrada" };
  const { f, xml: fx } = datos;
  if (!fx.detalles.length) return { success: false, error: "Factura sin detalles" };
  // Una factura ya emitida fuera de línea (CUF tipoEmision=2, ya impresa) solo viaja por paquete: reenviarla en línea cambiaría su CUF
  const [previa] = await db.select({ e: siatFacturas.codigoEmision, cuf: siatFacturas.cuf }).from(siatFacturas).where(eq(siatFacturas.idFactura, idFactura)).limit(1);
  if (previa?.e === 2) return { success: false, offline: true, error: "Factura emitida fuera de línea: se envía solo por paquete de contingencia.", cuf: previa.cuf ?? undefined };
  const sector = o.sector ?? (f.codigoDocumentoSector && f.codigoDocumentoSector > 1 ? f.codigoDocumentoSector : sectorParaEmision(fx));
  const errores = validarDetalleContraSector(fx, sector);
  if (errores.length) return { success: false, error: `Detalle de factura no válido para el sector ${sector}: ${errores.join("; ")}`, errores };

  const pv = o.pv ?? f.codigoPuntoVenta ?? 0;
  const cfg = await obtenerConfiguracionCompleta(pv);
  if (!cfg || !cfg.cufd) return { success: false, error: "Sin CUIS/CUFD disponible para el punto de venta." };
  const fila = (await filaConfig(pv))!;

  // Estado de emisión (ModoEmisionService): si estamos FUERA DE LÍNEA se intenta volver cuando toca; si sigue fuera,
  // se emite directamente en contingencia con el CUFD congelado al entrar (sin golpear al SIAT en cada venta).
  if (await modo.simulandoDesconexion()) {
    await modo.entrarFueraDeLinea({ cufd: cfg.cufd, codigoControlCufd: cfg.codigoControlCufd, cuis: cfg.cuis, codigoPuntoVenta: pv }, modo.MOTIVO_SERVICIO_CAIDO, modo.DETALLE_INSPECCION);
  } else if (await modo.estaFueraDeLinea()) {
    // Si la contingencia fue simulada, al apagar el simulador se vuelve sin esperar el próximo chequeo
    await modo.intentarVolverEnLinea(await modo.entradaSimulada());
  }
  const forzadoOffline = await modo.estaFueraDeLinea();
  if (forzadoOffline) {
    const cg = await modo.cufdCongelado();
    if (cg) { cfg.cufd = cg.cufd; if (cg.codigoControlCufd) cfg.codigoControlCufd = cg.codigoControlCufd; if (cg.cuis) cfg.cuis = cg.cuis; }
  }

  // Numeración propia del ambiente (F-000001): se asigna una sola vez
  let numero = numeracion.numeroDe(f.numeroFactura);
  if (numero == null) {
    numero = await numeracion.siguiente(ambienteActivo());
    await db.update(facturas).set({ numeroFactura: numeracion.formatear(numero), updatedAt: new Date() }).where(eq(facturas.id, f.id));
    fx.numeroSiat = numero;
  }
  const tipoFactura = f.tipoFacturaDocumento && f.tipoFacturaDocumento > 0 && sector === f.codigoDocumentoSector ? f.tipoFacturaDocumento : tipoFacturaDocumento(sector);
  const codigoEmision = siatParams.codigoEmision();

  const bloque = bloqueDesdeFactura(fx.cliente, f.codigoExcepcion, codigoEmision);
  const viol = validarBloque(bloque, codigoEmision);
  if (viol.length) return { success: false, error: "Datos del comprador inválidos para SIAT: " + viol.join("; ") };

  const fecha = new Date();
  fecha.setMilliseconds(0);
  const construir = (emision: number, tipoEmision: number) => {
    const cuf = generarCuf({ nit: cfg.nit, fecha, sucursal: cfg.codigoSucursal, modalidad: cfg.codigoModalidad, tipoEmision, tipoFactura, tipoDocumentoSector: sector,
      numeroFactura: numero!, puntoVenta: pv, codigoControlCufd: cfg.codigoControlCufd });
    const xml = generarXmlFactura(fx, { config: configXml(fila), cuf, cufd: cfg.cufd, fechaEmision: fecha, codigoDocumentoSector: sector, pvEfectivo: pv, codigoEmision: emision });
    return { cuf, xml };
  };

  let { cuf, xml } = construir(codigoEmision, siatParams.tipoEmision());
  await db.update(facturas).set({ cuf, cufd: cfg.cufd, updatedAt: new Date() }).where(eq(facturas.id, f.id));

  const baseReq = { nit: cfg.nit, cuis: cfg.cuis, cufd: cfg.cufd, codigoSucursal: cfg.codigoSucursal, codigoPuntoVenta: pv, codigoDocumentoSector: sector,
    codigoEmision, tipoFacturaDocumento: tipoFactura, codigoModalidad: cfg.codigoModalidad };
  const meta = { cuis: cfg.cuis, sector, tipoFactura, pv };

  let resp;
  try {
    if (forzadoOffline) throw new ForzadoOffline("Sistema fuera de línea (contingencia activa)");
    resp = await recepcionFactura(baseReq, xml);
    await modo.registrarExitoComunicacion();
  } catch (e) {
    // Sin conexión con el SIN: la factura queda FUERA DE LÍNEA (CUF regenerado con tipoEmision=2, CAFC) para el paquete de contingencia
    if (esTimeout(e) || e instanceof ForzadoOffline) {
      if (!(e instanceof ForzadoOffline)) await modo.entrarFueraDeLinea({ cufd: cfg.cufd, codigoControlCufd: cfg.codigoControlCufd, cuis: cfg.cuis, codigoPuntoVenta: pv }, modo.motivoSegunError((e as Error).message), (e as Error).message);
      const ver = e instanceof ForzadoOffline ? null : await verificacionEstado(baseReq, cuf).catch(() => null);
      if (ver?.transaccion === true && String(ver.codigoDescripcion ?? "").toUpperCase().includes("VALID")) {
        return await cerrarRespuesta(f.id, fx, cuf, xml, ver, cfg, meta, o);
      }
      const off = construir(2, 2);
      cuf = off.cuf; xml = off.xml;
      await db.update(facturas).set({ cuf, cufd: cfg.cufd, estadoSiat: "PENDIENTE", estado: "PENDIENTE_SIAT", codigoEmisionSiat: 2, codigoDocumentoSector: sector, tipoFacturaDocumento: tipoFactura,
        codigoPuntoVenta: pv, fechaEmision: fecha, updatedAt: new Date() }).where(eq(facturas.id, f.id));
      await guardarSiatFactura(f.id, { cuf, cufSinDigito: cuf.slice(0, 63), xmlGenerado: xml, xmlHash: sha256(xml), estadoSiat: "PENDIENTE", mensajeError: (e as Error).message,
        cuisUsado: cfg.cuis, cufdUsado: cfg.cufd, codigoAmbienteUsado: ambienteActivo(), codigoDocumentoSector: sector, tipoFacturaDocumento: tipoFactura,
        codigoPuntoVenta: pv, codigoEmision: 2, cafc: siatParams.cafc(sector) || null, estadoGeneral: "pendiente", reintentable: true, fechaEnvioSiat: new Date() }, true);
      await registrarAuditoria({ idUsuario: o.idUsuario, modulo: "siat", tabla: "facturas", registroId: f.id, accion: "EMISION_OFFLINE", despues: { cuf, motivo: (e as Error).message }, req: o.req });
      return { success: false, offline: true, error: "Sin conexión con SIAT: factura en contingencia (pendiente de paquete).", cuf, estado_siat: "PENDIENTE" };
    }
    return { success: false, error: (e as Error).message };
  }

  const data = resp.respuesta;
  if (data?.transaccion !== true) {
    const msgs = mensajesSiat(data);
    const errorMsg = textoMensajes(data) || "Rechazo SIAT";
    const codigo = msgs[0]?.codigo ? Number(msgs[0].codigo) : null;
    // CUFD inválido/vencido → renovar y reintentar una vez
    if (!o._reintento && (["1002", "1003", "1005"].includes(String(codigo)) || /CUFD/i.test(errorMsg))) {
      const r = await renovarCufd(fila, o.idUsuario);
      if (r.success) return emitirFactura(idFactura, { ...o, _reintento: true });
    }
    await guardarSiatFactura(f.id, { cuf, cufSinDigito: cuf.slice(0, 63), xmlGenerado: xml, xmlHash: sha256(xml), numeroRecepcion: null, estadoSiat: "RECHAZADA", respuestaSiat: j(data),
      mensajeError: errorMsg, codigoErrorSiat: codigo, fechaEnvioSiat: new Date(), fechaRespuestaSiat: new Date(), proximoReintento: new Date(Date.now() + 5 * 60_000),
      cuisUsado: cfg.cuis, cufdUsado: cfg.cufd, codigoAmbienteUsado: ambienteActivo(), codigoDocumentoSector: sector, tipoFacturaDocumento: tipoFactura, codigoPuntoVenta: pv,
      codigoEmision, estadoGeneral: "error", reintentable: true }, true);
    await db.update(facturas).set({ estadoSiat: "RECHAZADA", estado: "PENDIENTE_SIAT", codigoDocumentoSector: sector, updatedAt: new Date() }).where(eq(facturas.id, f.id));
    await registrarAuditoria({ idUsuario: o.idUsuario, modulo: "siat", tabla: "facturas", registroId: f.id, accion: "EMISION_RECHAZADA", despues: { error: errorMsg, codigo }, req: o.req });
    return { success: false, error: errorMsg, cuf };
  }
  return cerrarRespuesta(f.id, fx, cuf, xml, data, cfg, meta, o);
}

async function cerrarRespuesta(id: number, _fx: unknown, cuf: string, xml: string, data: any, cfg: { cuis: string; cufd: string }, m: { sector: number; tipoFactura: number; pv: number }, o: { idUsuario?: number | null; req?: Request }): Promise<ResultadoEmision> {
  const codigoRecepcion = data.codigoRecepcion ?? null;
  let est = resolverEstado(data);
  if (est === "desconocido" && codigoRecepcion) est = "pendiente";
  const estadoSiat = ({ validado: "VALIDADA", pendiente: "ENVIADA", observado: "OBSERVADA", rechazado: "RECHAZADA", desconocido: "ENVIADA" } as const)[est];
  const estadoFactura = est === "rechazado" ? "PENDIENTE_SIAT" : est === "observado" ? "OBSERVADA" : "EMITIDA";
  const error = estadoSiat === "RECHAZADA" || estadoSiat === "OBSERVADA";
  await db.update(facturas).set({ cuf, cufd: cfg.cufd, codigoRecepcion, estadoSiat, estado: estadoFactura, codigoEmisionSiat: siatParams.codigoEmision(), codigoDocumentoSector: m.sector,
    tipoFacturaDocumento: m.tipoFactura, codigoPuntoVenta: m.pv, fechaEmision: new Date(), fechaEmisionSiat: new Date(), fechaEnvioSiat: new Date(), updatedAt: new Date() }).where(eq(facturas.id, id));
  await guardarSiatFactura(id, { cuf, cufSinDigito: cuf.slice(0, 63), xmlGenerado: xml, xmlHash: sha256(xml), numeroRecepcion: codigoRecepcion, estadoSiat, respuestaSiat: j(data),
    mensajeError: error ? textoMensajes(data) : null, codigoErrorSiat: null, fechaEnvioSiat: new Date(), fechaRespuestaSiat: new Date(), proximoReintento: null, cuisUsado: cfg.cuis,
    cufdUsado: cfg.cufd, codigoAmbienteUsado: ambienteActivo(), codigoDocumentoSector: m.sector, tipoFacturaDocumento: m.tipoFactura, codigoPuntoVenta: m.pv,
    codigoEmision: siatParams.codigoEmision(), estadoGeneral: error ? "error" : "completada", reintentable: error }, true);
  await registrarAuditoria({ idUsuario: o.idUsuario, modulo: "siat", tabla: "facturas", registroId: id, accion: "EMISION", despues: { cuf, estadoSiat, codigoRecepcion }, req: o.req });
  if (!error) await enviarCorreoDocumento(id, "emision", o); // mejor esfuerzo (cliente con correo)
  return { success: true, cuf, codigo_recepcion: codigoRecepcion, estado_siat: estadoSiat, estado_recepcion: est };
}

export const reintentarEmision = (id: number, o: Parameters<typeof emitirFactura>[1] = {}) => emitirFactura(id, o);

export async function xmlDeFactura(id: number): Promise<string | null> {
  const [r] = await db.select({ x: siatFacturas.xmlGenerado }).from(siatFacturas).where(eq(siatFacturas.idFactura, id)).limit(1);
  return r?.x ?? null;
}
void and;
