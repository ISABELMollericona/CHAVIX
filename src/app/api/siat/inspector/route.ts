import { con } from "@/lib/ventas/api";
import { q, sql } from "@/lib/siat/db";
import { ambienteOrNull, modalidad, codigoSistema, nitEnv, endpoint } from "@/lib/siat/config";
import { cargarCredenciales } from "@/lib/siat/credenciales-bd";

export const maxDuration = 30;

/** Monitor de envíos: configuración activa (sin token) + últimos registros de siat_facturas. Solo lectura. */
export const GET = con("impuestos|ventas_facturacion", "ver", async (_a, req) => {
  const sp = new URL(req.url).searchParams, est = sp.get("estado") ?? "", bus = (sp.get("buscar") ?? "").trim();
  await cargarCredenciales(); // el ambiente guardado en Configuración manda sobre el entorno
  const patron = "%" + bus.replace(/[\\%_]/g, "\\$&") + "%"; // % y _ se buscan como texto, no como comodines
  let wsdl: string | null = null;
  try { wsdl = endpoint("compra_venta"); } catch { wsdl = null; }
  const [cfg] = await q(sql`SELECT cuis, fecha_vigencia_cuis, fecha_vigencia_cufd, nit, codigo_sistema, codigo_ambiente, codigo_modalidad, codigo_sucursal, codigo_punto_venta
    FROM siat_config WHERE activo = true AND (${ambienteOrNull() ?? 0} = 0 OR codigo_ambiente = ${ambienteOrNull() ?? 0}) ORDER BY id DESC LIMIT 1`);
  const facturas = await q(sql`SELECT sf.id, sf.id_factura, sf.cuf, sf.estado_siat, sf.numero_recepcion, sf.fecha_envio_siat, sf.intentos_envio, sf.mensaje_error, sf.codigo_documento_sector
    FROM siat_facturas sf
    WHERE (${est} = '' OR sf.estado_siat = ${est}) AND (${bus} = '' OR sf.cuf ILIKE ${patron} OR sf.id_factura::text = ${bus})
    ORDER BY sf.id DESC LIMIT 30`);
  return { success: true, ambiente: ambienteOrNull(), modalidad: modalidad(), nit: nitEnv() || cfg?.nit || null, codigo_sistema: codigoSistema() || cfg?.codigo_sistema || null, wsdl, config: cfg ?? null, facturas };
});
