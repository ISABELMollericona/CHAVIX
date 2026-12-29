import { desc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { dbTx } from "@/db/tx";
import { facturas, siatAnulaciones, siatFacturas } from "@/db/schema";
import { registrarAuditoria } from "@/lib/audit";
import { anular } from "@/lib/siat/anulacion";
import { con } from "@/lib/ventas/api";
import { efectosDeAnulacion } from "@/lib/ventas/efectos-factura";
import { revertirVenta } from "@/lib/finanzas/contabilidad-automatica";

export const maxDuration = 90;

const fallo = (message: string, status: number, extra: object = {}) => Response.json({ success: false, message, ...extra }, { status });

/**
 * FacturasController::reintentarAnulacionSiat: la factura ya está ANULADA en el sistema y solo falta que el SIN la confirme.
 * Al confirmarse se completa el stock y la contabilidad si faltaban (repetirlo no duplica).
 */
export const POST = con<{ id: string }>("ventas_facturacion|impuestos", "editar", async (a, req, p) => {
  const id = Number(p.id);
  const [f] = Number.isInteger(id) ? await db.select().from(facturas).where(eq(facturas.id, id)).limit(1) : [];
  if (!f) return fallo("Factura no encontrada", 404, { code: "FACTURA_NOT_FOUND" });
  if (f.estado !== "ANULADA" || !["ERROR_ANULACION", "ERROR_CONEXION", "ANULADA_LOCALMENTE"].includes((f.estadoSiat ?? "").toUpperCase()))
    return fallo("La factura no tiene una anulación SIAT fallida que se pueda reintentar.", 422, { code: "ANULACION_NOT_RETRYABLE", estado_siat: f.estadoSiat });
  const cuf = f.cuf;
  if (!cuf) return fallo("La factura nunca se emitió en SIAT (no tiene CUF): ya está anulada en el sistema y no hay nada que anular en el SIN.", 422, { code: "CUF_NOT_FOUND" });
  const [sf] = await db.select().from(siatFacturas).where(eq(siatFacturas.idFactura, id)).limit(1);
  if (sf && ["EN_PAQUETE", "ENVIADA"].includes((sf.estadoSiat ?? "").toUpperCase()))
    return fallo("La factura está en un paquete de contingencia que el SIN todavía no validó. Reintente la anulación cuando el paquete quede validado.", 409, { code: "FACTURA_EN_PAQUETE", estado_siat: f.estadoSiat });

  // Doble clic o dos cajeros a la vez: una sola solicitud al SIN por factura (el candado dura lo que la transacción).
  return dbTx().transaction(async (tx) => {
    const libre = (await tx.execute(sql`SELECT pg_try_advisory_xact_lock(hashtext(${"anulacion:" + id})) AS ok`)) as unknown as { rows: { ok: boolean }[] };
    if (!libre.rows[0]?.ok) return fallo("Ya hay un reintento de anulación en curso para esta factura. Espere unos segundos.", 409, { code: "REINTENTO_EN_CURSO" });

    const [anterior] = sf ? await db.select().from(siatAnulaciones).where(eq(siatAnulaciones.siatFacturaId, sf.id)).orderBy(desc(siatAnulaciones.id)).limit(1) : [];
    const motivo = [1, 2, 3, 4].includes(Number(anterior?.codigoMotivo)) ? Number(anterior!.codigoMotivo) : 1;
    const r = await anular(cuf, { motivo, descripcion: f.motivoAnulacion ?? undefined, idUsuario: a.usuario.id, permitirAnuladaConError: true, req });
    const codigos = r.codigos ?? [];
    const confirmar = async (estadoSiat: "ANULADA" | "ANULADA_LOCALMENTE") => {
      await db.update(facturas).set({ estado: "ANULADA", estadoSiat, updatedAt: new Date() }).where(eq(facturas.id, id));
      await db.update(siatFacturas).set({ estadoSiat, updatedAt: new Date() }).where(eq(siatFacturas.idFactura, id));
      await revertirVenta(id);
      await efectosDeAnulacion(id, a.usuario.id);
      await registrarAuditoria({ idUsuario: a.usuario.id, modulo: "siat", tabla: "facturas", registroId: id, accion: "REINTENTO_ANULACION", despues: { estadoSiat, codigos }, req });
    };
    // 936 = el SIN ya la tiene anulada: el intento anterior sí llegó a procesarse.
    if (r.success || codigos.includes(936)) {
      await confirmar("ANULADA");
      return { success: true, code: "CANCELLED_OK", estado_siat: "ANULADA",
        message: codigos.includes(936) ? "El SIN ya tenía registrada la anulación de esta factura. Quedó confirmada." : "La anulación fue confirmada por SIAT." };
    }
    // 924 = el SIN no conoce la factura: no hay nada que anular allá.
    if (codigos.includes(924)) {
      await confirmar("ANULADA_LOCALMENTE");
      return { success: true, code: "SIN_REGISTRO_SIAT", estado_siat: "ANULADA_LOCALMENTE", message: "El SIN no tiene registro de esta factura, así que no hay nada que anular allá. Queda anulada solo en el sistema." };
    }
    const message = codigos.includes(934) ? "El SIN rechazó la anulación por estar fuera de plazo. Ya no se puede anular en SIAT; consulte con su contador."
      : r.bloqueo_definitivo ? (r.error ?? "La anulación no se puede reintentar.") : "SIAT todavía no confirmó la anulación. Puede volver a intentarlo más tarde.";
    return fallo(message, 422, { error_siat: r.error ?? "Respuesta no confirmada por SIAT", estado_siat: f.estadoSiat });
  });
});
