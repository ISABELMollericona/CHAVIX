/**
 * Port de SolucionadorPaquetesService (reparaciones que solo tocan la base local; no llaman al SIAT).
 * Sin `aplicar` es de solo lectura. Chequeos portados: paquetes atascados/sin validar, facturas en paquete muerto,
 * filas SIAT huérfanas/duplicadas, facturas desincronizadas, eventos zombie, facturas vencidas (48 h) y observaciones sin paquete.
 * No portados (ver siat-handover.md): chequeos de CAFC/rangos, punto de venta/sector incorrecto, datos de cliente, CUIS/CUFD/token por vencer.
 */
import { q, sql } from "./db";
import { registrarAuditoria } from "@/lib/audit";
import { validarPaquete } from "./paquetes";
import { registrarVentanasPendientes } from "./eventos";

const OFFLINE = ["PENDIENTE_SIAT", "SOAP_ERROR", "ERROR_CONEXION", "OBSERVADA"];
const SF_ERROR = ["ERROR_CONEXION", "RECHAZADA", "SOAP_ERROR", "ERROR", "VALIDACION_FALLIDA", "OBSERVADA"];
const SF_COLA = ["PENDIENTE", "EN_PAQUETE", ...SF_ERROR.filter((e) => e !== "OBSERVADA"), "OBSERVADA"];
const PAQ_EN_VUELO = ["generado", "pendiente", "enviando", "enviado", "procesando", "timeout"];

export type Hallazgo = { codigo: string; severidad: "alta" | "media" | "baja"; titulo: string; ids: number[]; accion: string; manual: boolean; reparados?: number };
const ids = (r: { id: number | string }[]) => r.map((x) => Number(x.id));
const lista = (a: string[]) => sql`(${sql.join(a.map((x) => sql`${x}`), sql`, `)})`;

export async function ejecutar(aplicar = false, o: { minutos?: number } = {}) {
  const minutos = Math.max(1, o.minutos ?? 30);
  const limite = new Date(Date.now() - minutos * 60_000);
  const hallazgos: Hallazgo[] = [];
  const errores: Record<string, string> = {};
  const h = (codigo: string, severidad: Hallazgo["severidad"], titulo: string, i: number[], accion: string, manual = false) => {
    const x: Hallazgo = { codigo, severidad, titulo, ids: i, accion, manual }; hallazgos.push(x); return x;
  };
  const chequear = async (n: string, fn: () => Promise<void>) => { try { await fn(); } catch (e) { errores[n] = (e as Error).message.slice(0, 200); } };

  await chequear("paquetesAtascados", async () => {
    const sinResp = ids(await q(sql`SELECT id FROM siat_paquetes WHERE estado_paquete IN ${lista(PAQ_EN_VUELO)} AND (codigo_recepcion IS NULL OR codigo_recepcion = '') AND created_at < ${limite}`));
    const conResp = ids(await q(sql`SELECT id FROM siat_paquetes WHERE estado_paquete IN ${lista(PAQ_EN_VUELO)} AND codigo_recepcion IS NOT NULL AND codigo_recepcion <> '' AND created_at < ${limite}`));
    if (sinResp.length) {
      const x = h("PAQUETE_ATASCADO", "alta", "Paquetes sin respuesta del SIN que retienen facturas", sinResp, "Marcar rechazado y devolver sus facturas a la cola");
      if (aplicar) {
        for (const id of sinResp) {
          await q(sql`UPDATE siat_facturas SET estado_siat='PENDIENTE', paquete_id=NULL, id_evento=NULL, proximo_reintento=NULL, intentos_envio=0, estado_general='pendiente', updated_at=now()
            WHERE paquete_id=${id} AND estado_siat NOT IN ('ACEPTADA','VALIDADA')`);
          await q(sql`UPDATE siat_paquetes SET estado_paquete='rechazado', mensaje_error=${`Liberado por el solucionador: sin respuesta del SIN tras ${minutos} min.`}, updated_at=now() WHERE id=${id}`);
        }
        x.reparados = sinResp.length;
      }
    }
    if (conResp.length) h("PAQUETE_SIN_VALIDAR", "media", "Paquetes recibidos por el SIN pero sin validar", conResp, "Validar con SIAT (modo enviar). No se liberan para no duplicar.", true);
  });

  await chequear("facturasEnPaqueteMuerto", async () => {
    const r = ids(await q(sql`SELECT sf.id FROM siat_facturas sf LEFT JOIN siat_paquetes p ON p.id = sf.paquete_id
      WHERE sf.paquete_id IS NOT NULL AND sf.estado_siat IN ${lista(["EN_PAQUETE", ...SF_ERROR])}
      AND (p.id IS NULL OR p.estado_paquete IN ('rechazado','observado','error','cancelado','anulado'))
      AND EXISTS (SELECT 1 FROM facturas f WHERE f.id = sf.id_factura)`));
    if (!r.length) return;
    const x = h("FACTURA_EN_PAQUETE_MUERTO", "alta", "Facturas atadas a un paquete rechazado/observado/inexistente", r, "Desligar del paquete y devolver a PENDIENTE para reagrupar");
    if (aplicar) { await q(sql`UPDATE siat_facturas SET estado_siat='PENDIENTE', paquete_id=NULL, id_evento=NULL, proximo_reintento=NULL, intentos_envio=0, estado_general='pendiente', updated_at=now() WHERE id = ANY(${r})`); x.reparados = r.length; }
  });

  await chequear("siatFacturasHuerfanas", async () => {
    const r = ids(await q(sql`SELECT sf.id FROM siat_facturas sf WHERE sf.estado_siat IN ${lista(SF_COLA)} AND NOT EXISTS (SELECT 1 FROM facturas f WHERE f.id = sf.id_factura)`));
    if (!r.length) return;
    const x = h("SIAT_FACTURA_HUERFANA", "media", "Registros SIAT sin factura (la factura ya no existe)", r, "Descartar de la cola (estado HUERFANA); no se borra nada");
    if (aplicar) { await q(sql`UPDATE siat_facturas SET estado_siat='HUERFANA', estado_general='descartada', paquete_id=NULL, notas=${"Descartada por el solucionador " + new Date().toISOString() + ": la factura no existe."}, updated_at=now() WHERE id = ANY(${r})`); x.reparados = r.length; }
  });

  await chequear("siatFacturasDuplicadas", async () => {
    const r = ids(await q(sql`SELECT s.id FROM siat_facturas s JOIN (SELECT id_factura, MAX(id) keep_id FROM siat_facturas WHERE estado_siat IN ${lista(SF_COLA)} GROUP BY id_factura HAVING COUNT(*) > 1) d
      ON d.id_factura = s.id_factura WHERE s.estado_siat IN ${lista(SF_COLA)} AND s.id <> d.keep_id`));
    if (!r.length) return;
    const x = h("SIAT_FACTURA_DUPLICADA", "media", "Facturas con varias filas SIAT pendientes a la vez", r, "Conservar la más reciente y marcar las otras DUPLICADA");
    if (aplicar) { await q(sql`UPDATE siat_facturas SET estado_siat='DUPLICADA', estado_general='descartada', paquete_id=NULL, updated_at=now() WHERE id = ANY(${r})`); x.reparados = r.length; }
  });

  await chequear("facturasDesincronizadas", async () => {
    const r = ids(await q(sql`SELECT f.id FROM facturas f WHERE f.estado IN ${lista(OFFLINE)} AND EXISTS (SELECT 1 FROM siat_facturas sf WHERE sf.id_factura = f.id AND sf.estado_siat IN ('ACEPTADA','VALIDADA'))`));
    if (!r.length) return;
    const x = h("FACTURA_ESTADO_DESINCRONIZADO", "alta", "Facturas aceptadas por el SIN que siguen como pendientes en el sistema", r, "Pasar facturas.estado a EMITIDA (estado_siat = el del SIN)");
    if (aplicar) {
      await q(sql`UPDATE facturas f SET estado='EMITIDA', estado_siat = COALESCE((SELECT sf.estado_siat FROM siat_facturas sf WHERE sf.id_factura = f.id AND sf.estado_siat IN ('ACEPTADA','VALIDADA') ORDER BY sf.id DESC LIMIT 1), 'VALIDADA') WHERE f.id = ANY(${r})`);
      x.reparados = r.length;
    }
  });

  await chequear("eventosZombie", async () => {
    const r = ids(await q(sql`SELECT e.id FROM siat_eventos e WHERE e.estado_evento IN ('registrado','pendiente') AND (e.codigo_recepcion IS NULL OR e.codigo_recepcion = '') AND e.created_at < ${limite}
      AND e.fecha_fin_evento IS NULL AND NOT EXISTS (SELECT 1 FROM siat_paquetes p WHERE p.id_evento = e.id AND p.estado_paquete <> 'anulado')`));
    if (!r.length) return;
    const x = h("EVENTO_ZOMBIE", "baja", "Eventos registrados localmente que el SIN nunca confirmó", r, "Cerrar como error para que no se reutilicen ni cuenten como activos");
    if (aplicar) { await q(sql`UPDATE siat_eventos SET estado_evento='error', mensaje_error='Cerrado por el solucionador: el SIN nunca devolvió código de recepción.', updated_at=now() WHERE id = ANY(${r})`); x.reparados = r.length; }
  });

  await chequear("facturasVencidas48h", async () => {
    const r = ids(await q(sql`SELECT f.id FROM facturas f WHERE f.estado IN ${lista(OFFLINE)} AND f.cuf IS NOT NULL AND f.cuf <> '' AND f.fecha_emision < now() - interval '48 hours'
      AND NOT EXISTS (SELECT 1 FROM siat_facturas sf WHERE sf.id_factura = f.id AND sf.estado_siat IN ('ACEPTADA','VALIDADA'))
      AND NOT EXISTS (SELECT 1 FROM siat_facturas sr WHERE sr.id_factura = f.id AND sr.estado_siat IN ('RECHAZADA','ERROR','VALIDACION_FALLIDA','SOAP_ERROR') AND sr.paquete_id IS NULL)`));
    if (r.length) h("FACTURA_VENCIDA_48H", "media", "Facturas offline con más de 48 h sin enviar (límite normativo)", r, "Enviarlas cuanto antes; si el SIN las observa, revisar el motivo en el detalle del paquete", true);
  });

  const reparados = hallazgos.reduce((n, x) => n + (x.reparados ?? 0), 0);
  if (aplicar && reparados) await registrarAuditoria({ modulo: "siat", tabla: "siat_facturas", accion: "SOLUCIONADOR_APLICAR", despues: { hallazgos: hallazgos.filter((x) => x.reparados).map((x) => ({ c: x.codigo, n: x.reparados })) } });
  return { aplicado: aplicar, hallazgos, resumen: { total: hallazgos.length, reparados, manuales: hallazgos.filter((x) => x.manual).length }, chequeosConError: errores };
}

/** `--enviar`: valida los paquetes ya recibidos por el SIN (sin duplicar) y registra las ventanas de contingencia cerradas sin registrar. */
export async function validarRecibidos(minutos = 30) {
  const ps = ids(await q(sql`SELECT id FROM siat_paquetes WHERE estado_paquete IN ${lista(PAQ_EN_VUELO)} AND codigo_recepcion IS NOT NULL AND codigo_recepcion <> '' AND created_at < ${new Date(Date.now() - minutos * 60_000)}`));
  const out: unknown[] = [];
  for (const id of ps) { try { out.push({ id, ...(await validarPaquete(id)) }); } catch (e) { out.push({ id, error: (e as Error).message }); } }
  const ventanas = await registrarVentanasPendientes().catch((e) => [{ success: false, error: (e as Error).message }]);
  return { paquetesValidados: out, ventanas };
}
