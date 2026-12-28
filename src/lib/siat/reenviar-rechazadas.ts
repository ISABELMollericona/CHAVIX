/** «Reenviar todo» de la campana: vuelve a mandar al SIN las facturas rechazadas y dice la verdad del resultado. */
import { q, sql } from "./db";
import { simulandoDesconexion } from "./modo-emision";
import { emitirFactura } from "./emision";
import { procesarPendientes } from "./procesar-pendientes";
import { rechazadas } from "./avisos";

const POR_VEZ = 20;

export async function reenviarRechazadas(o: { idUsuario?: number | null; req?: Request }) {
  if (await simulandoDesconexion()) return { success: false, enviados: 0, error: "Modo Inspección activo: el envío se autoriza desde la pantalla de SIAT." };
  const filas = await q<{ id: number; id_factura: number; codigo_emision: number | null }>(
    sql`SELECT id, id_factura, codigo_emision FROM siat_facturas WHERE ${rechazadas} ORDER BY id LIMIT ${POR_VEZ}`);
  let enviados = 0, porPaquete = false;
  const errores: string[] = [];
  for (const f of filas) {
    if (Number(f.codigo_emision) === 2) {
      // Hecha sin conexión: ya se entregó con su código, así que vuelve a la cola para ir en paquete.
      await q(sql`UPDATE siat_facturas SET estado_siat='PENDIENTE', estado_general='pendiente', paquete_id=NULL, id_evento=NULL, updated_at=now() WHERE id=${f.id}`);
      porPaquete = true;
      continue;
    }
    try {
      const r = await emitirFactura(Number(f.id_factura), o);
      if (r.success && !["RECHAZADA", "OBSERVADA"].includes(String(r.estado_siat))) enviados++;
      else errores.push(r.error || "Impuestos volvió a rechazar la factura");
    } catch (e) { errores.push((e as Error).message); }
  }
  if (porPaquete || !filas.length) {
    try {
      const p = await procesarPendientes(o);
      enviados += p.enviados ?? 0;
      if (!p.success && p.error) errores.push(p.error);
    } catch (e) { errores.push((e as Error).message); }
  }
  return { success: !errores.length, enviados, error: [...new Set(errores)].join(" | ") || undefined };
}
