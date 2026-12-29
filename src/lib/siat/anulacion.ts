/** Port de AnulacionService: anulación y reversión de anulación de facturas y notas. */
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { facturas, notasCreditoDebito, siatFacturas, siatAnulaciones, siatReversiones } from "@/db/schema";
import { anulacion, reversionAnulacion } from "./operaciones-soap";
import { obtenerConfiguracionCompleta, filaConfig } from "./credenciales";
import { cargarCredenciales } from "./credenciales-bd";
import { cufFormatoValido } from "./cuf";
import { ambienteActivo, siatParams } from "./config";
import { resolverEstado } from "./estado-recepcion";
import { textoMensajes, mensajesSiat } from "./soap";
import { registrarAuditoria } from "@/lib/audit";
import { contabilizarVenta, revertirVenta } from "@/lib/finanzas/contabilidad-automatica";
import { efectosDeAnulacion, sincronizarAsientoNota } from "@/lib/ventas/efectos-factura";

export type ResultadoAnulacion = { success: boolean; error?: string; cuf?: string; codigoRecepcion?: string | null; bloqueo_definitivo?: boolean; codigos?: number[]; aviso?: string | null };

function confirmada(d: any): boolean {
  if (d?.transaccion !== true) return false;
  const c = d.codigoEstado ?? d.codigoRecepcionEstado;
  if (c == null || c === "") return true;
  return ![902, 904].includes(Number(c));
}
const j = (v: unknown) => JSON.parse(JSON.stringify(v ?? null));

async function localizar(cuf: string) {
  const [f] = await db.select().from(facturas).where(eq(facturas.cuf, cuf)).limit(1);
  if (f) return { factura: f, nota: null as null };
  const [n] = await db.select().from(notasCreditoDebito).where(eq(notasCreditoDebito.cuf, cuf)).limit(1);
  return { factura: null as null, nota: n ?? null };
}

async function contexto(cuf: string, factura: typeof facturas.$inferSelect | null, sector: number, tipo: number, pv: number | null) {
  // ambienteActivo() exige credenciales de BD ya cargadas (si no, lanza "Ambiente SIAT no definido" → 500)
  await cargarCredenciales();
  const [sf] = factura ? await db.select().from(siatFacturas).where(eq(siatFacturas.idFactura, factura.id)).limit(1) : [];
  if (sf && sf.codigoAmbienteUsado != null && Number(sf.codigoAmbienteUsado) !== ambienteActivo())
    return { error: `La factura pertenece a otro ambiente SIAT (${sf.codigoAmbienteUsado}) distinto del ambiente activo; no se envía al SIN.` } as const;
  const sectorEf = factura ? Number(factura.codigoDocumentoSector ?? sf?.codigoDocumentoSector ?? sector) : sector;
  const tipoEf = Number(factura?.tipoFacturaDocumento ?? sf?.tipoFacturaDocumento ?? tipo);
  // una nota no trae punto de venta propio: se usa el configurado (no 0)
  const pvEf = Number(pv ?? sf?.codigoPuntoVenta ?? factura?.codigoPuntoVenta ?? (await filaConfig())?.codigoPuntoVenta ?? 0);
  const cfg = await obtenerConfiguracionCompleta(pvEf);
  if (!cfg || !cfg.cuis || !cfg.cufd) return { error: "No se pudo obtener configuración CUIS/CUFD" } as const;
  return { sf, sectorEf, tipoEf, pvEf, cfg };
}

export async function anular(cufIn: string, o: { motivo?: number; sector?: number; tipo?: number; pv?: number | null; codigoEmision?: number | null; idUsuario?: number | null; descripcion?: string; permitirAnuladaConError?: boolean; req?: Request } = {}): Promise<ResultadoAnulacion> {
  const cuf = cufIn.trim().toUpperCase();
  if (!cufFormatoValido(cuf)) return { success: false, error: "CUF inválido", bloqueo_definitivo: true };
  const { factura, nota } = await localizar(cuf);
  if (!factura && !nota) return { success: false, error: "Documento no encontrado en base de datos", bloqueo_definitivo: true };
  const estado = factura ? factura.estado : nota!.estadoSiat;
  const estadoSiat = factura ? factura.estadoSiat : nota!.estadoSiat;
  if ((!o.permitirAnuladaConError && estado === "ANULADA") || estadoSiat === "ANULADA") return { success: false, error: "El documento ya está anulado", bloqueo_definitivo: true };
  if (estadoSiat === "REVERTIDA") return { success: false, error: "El documento fue revertido, no se puede anular nuevamente", bloqueo_definitivo: true };
  const fe = factura ? factura.fechaEmision ?? factura.fecha ?? factura.createdAt : nota!.createdAt;
  if (fe) {
    const dias = Math.floor(Math.abs(Date.now() - new Date(fe).getTime()) / 86_400_000);
    if (dias > 60) return { success: false, error: `No se puede anular: han transcurrido ${dias} días desde la emisión. El plazo máximo permitido es de 60 días.`, bloqueo_definitivo: true };
  }
  const motivo = o.motivo ?? 1;
  const ctx = await contexto(cuf, factura, o.sector ?? 1, o.tipo ?? 1, o.pv ?? null);
  if ("error" in ctx) return { success: false, error: ctx.error };
  const { cfg, sf, sectorEf, tipoEf, pvEf } = ctx;
  const [reg] = await db.insert(siatAnulaciones).values({ siatFacturaId: sf?.id ?? null, cuf, codigoMotivo: motivo, descripcionMotivo: o.descripcion ?? null, cuis: cfg.cuis, cufd: cfg.cufd,
    estado: "PENDIENTE", usuarioId: o.idUsuario ?? null }).returning({ id: siatAnulaciones.id });
  let data: any;
  try {
    data = await anulacion({ nit: cfg.nit, cuis: cfg.cuis, cufd: cfg.cufd, codigoSucursal: cfg.codigoSucursal, codigoPuntoVenta: pvEf, codigoDocumentoSector: sectorEf,
      codigoEmision: o.codigoEmision ?? siatParams.codigoEmision(), tipoFacturaDocumento: tipoEf, codigoModalidad: cfg.codigoModalidad }, cuf, motivo);
  } catch (e) {
    await db.update(siatAnulaciones).set({ estado: "ERROR", mensajeError: (e as Error).message, fechaEnvio: new Date(), intentos: 1, proximoReintento: new Date(Date.now() + 5 * 60_000), updatedAt: new Date() }).where(eq(siatAnulaciones.id, reg.id));
    return { success: false, error: (e as Error).message };
  }
  const ok = confirmada(data);
  await db.update(siatAnulaciones).set({ estado: ok ? "ACEPTADA" : "RECHAZADA", codigoRecepcion: data?.codigoRecepcion ?? null, respuestaSiat: j(data), mensajeError: ok ? null : textoMensajes(data),
    fechaEnvio: new Date(), fechaRespuesta: new Date(), intentos: 1, updatedAt: new Date() }).where(eq(siatAnulaciones.id, reg.id));
  if (!ok) return { success: false, error: textoMensajes(data) || "El SIN no confirmó la anulación", codigos: mensajesSiat(data).map((m) => Number(m.codigo)).filter(Boolean) };
  let aviso: string | null = null;
  if (factura) {
    await db.update(facturas).set({ estado: "ANULADA", estadoSiat: "ANULADA", motivoAnulacion: o.descripcion ?? factura.motivoAnulacion, fechaAnulacion: new Date(), idUsuarioAnulacion: o.idUsuario ?? null, updatedAt: new Date() }).where(eq(facturas.id, factura.id));
    await db.update(siatFacturas).set({ estadoSiat: "ANULADA", updatedAt: new Date() }).where(eq(siatFacturas.idFactura, factura.id));
    await revertirVenta(factura.id);
    aviso = await efectosDeAnulacion(factura.id, o.idUsuario);
  } else {
    await db.update(notasCreditoDebito).set({ estadoSiat: "ANULADA", updatedAt: new Date() }).where(eq(notasCreditoDebito.id, nota!.id));
    await sincronizarAsientoNota(nota!.id, o.idUsuario);
  }
  await registrarAuditoria({ idUsuario: o.idUsuario, modulo: "siat", tabla: factura ? "facturas" : "notas_credito_debito", registroId: (factura ?? nota)!.id, accion: "ANULACION_SIAT", despues: { cuf, motivo, codigoRecepcion: data?.codigoRecepcion }, req: o.req });
  return { success: true, cuf, codigoRecepcion: data?.codigoRecepcion ?? null, aviso };
}

export async function revertir(cufIn: string, o: { motivo?: number; sector?: number; tipo?: number; pv?: number | null; codigoEmision?: number | null; idUsuario?: number | null; req?: Request } = {}): Promise<ResultadoAnulacion> {
  const cuf = cufIn.trim().toUpperCase();
  const { factura, nota } = await localizar(cuf);
  if (!factura && !nota) return { success: false, error: "Documento no encontrado en base de datos" };
  const estadoSiat = factura ? factura.estadoSiat : nota!.estadoSiat;
  if (factura && factura.estado !== "ANULADA") return { success: false, error: "Solo se pueden revertir documentos anulados. Estado actual: " + factura.estado };
  if (nota && estadoSiat !== "ANULADA") return { success: false, error: "Solo se pueden revertir notas anuladas. Estado SIAT actual: " + estadoSiat };
  if (estadoSiat === "REVERTIDA") return { success: false, error: "Este documento ya fue revertido previamente. La reversión solo se permite una vez." };
  const ctx = await contexto(cuf, factura, o.sector ?? 1, o.tipo ?? 1, o.pv ?? null);
  if ("error" in ctx) return { success: false, error: ctx.error };
  const { cfg, sf, sectorEf, tipoEf, pvEf } = ctx;
  const [reg] = await db.insert(siatReversiones).values({ idSiatFactura: sf?.id ?? null, cufOriginal: cuf, codigoMotivoReverso: o.motivo ?? 1, descripcionMotivo: "Reversión de anulación", cufdReverso: cfg.cufd,
    cuisReverso: cfg.cuis, estadoReverso: "pendiente", usuarioId: o.idUsuario ?? null }).returning({ id: siatReversiones.id });
  let data: any;
  try {
    data = await reversionAnulacion({ nit: cfg.nit, cuis: cfg.cuis, cufd: cfg.cufd, codigoSucursal: cfg.codigoSucursal, codigoPuntoVenta: pvEf, codigoDocumentoSector: sectorEf,
      codigoEmision: o.codigoEmision ?? siatParams.codigoEmision(), tipoFacturaDocumento: tipoEf, codigoModalidad: cfg.codigoModalidad }, cuf);
  } catch (e) {
    await db.update(siatReversiones).set({ estadoReverso: "error", mensajeError: (e as Error).message, intentos: 1, updatedAt: new Date() }).where(eq(siatReversiones.id, reg.id));
    return { success: false, error: (e as Error).message };
  }
  const ok = confirmada(data);
  await db.update(siatReversiones).set({ estadoReverso: ok ? "aceptada" : "rechazada", codigoRecepcion: data?.codigoRecepcion ?? null, respuestaSiat: j(data),
    mensajeError: ok ? null : textoMensajes(data), fechaEnvio: new Date(), fechaRespuesta: new Date(), intentos: 1, updatedAt: new Date() }).where(eq(siatReversiones.id, reg.id));
  if (!ok) return { success: false, error: textoMensajes(data) || "El SIN no confirmó la reversión" };
  let aviso: string | null = null;
  if (factura) {
    await db.update(facturas).set({ estado: "VALIDA", estadoSiat: "REVERTIDA", updatedAt: new Date() }).where(eq(facturas.id, factura.id));
    await db.update(siatFacturas).set({ estadoSiat: "REVERTIDA", updatedAt: new Date() }).where(eq(siatFacturas.idFactura, factura.id));
    await contabilizarVenta({ facturaId: factura.id, total: Number(factura.total), idUsuario: o.idUsuario, sucursalId: factura.sucursalId });
    aviso = await efectosDeAnulacion(factura.id, o.idUsuario);
  } else {
    await db.update(notasCreditoDebito).set({ estadoSiat: "REVERTIDA", updatedAt: new Date() }).where(eq(notasCreditoDebito.id, nota!.id));
    await sincronizarAsientoNota(nota!.id, o.idUsuario);
  }
  await registrarAuditoria({ idUsuario: o.idUsuario, modulo: "siat", tabla: factura ? "facturas" : "notas_credito_debito", registroId: (factura ?? nota)!.id, accion: "REVERSION_SIAT", despues: { cuf }, req: o.req });
  void resolverEstado;
  return { success: true, cuf, codigoRecepcion: data?.codigoRecepcion ?? null, aviso };
}
