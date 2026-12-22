import { con } from "@/lib/ventas/api";
import { q, sql } from "@/lib/siat/db";

export const maxDuration = 60;

const MAPA_EMISION: Record<number, string> = { 1: "ONLINE", 2: "OFFLINE", 3: "MASIVA" };

/** Historial de facturas (equivalente a FacturasController@apiListarFacturas). Responde { success, facturas }. */
export const GET = con("ventas_historial|ventas_facturacion|impuestos", "ver", async (_a, req) => {
  const p = new URL(req.url).searchParams;
  const estado = p.get("estado") || null;
  const desde = p.get("fecha_desde") || p.get("desde") || null;
  const hasta = p.get("fecha_hasta") || p.get("hasta") || null;
  const b = (p.get("buscar") ?? "").trim();
  const like = b ? `%${b}%` : null;

  const rows = await q<any>(sql`
    SELECT f.id, f.cuf, f.fecha_emision, f.fecha, f.total, f.estado, f.estado_siat, f.numero_factura, f.numero_factura_original,
           f.numero_factura_cafc, f.tipo_factura_documento,
           COALESCE(c.nombre, f.cliente_nombre, 'S/N') AS cliente_nombre,
           COALESCE(c.nit_ci, f.cliente_nit_ci, 'S/N') AS cliente_nit,
           COALESCE(c.correo, '') AS cliente_correo, COALESCE(c.telefono, '') AS cliente_telefono,
           COALESCE(u.nombre, 'S/N') AS usuario_nombre,
           (SELECT sf.codigo_emision FROM siat_facturas sf WHERE sf.id_factura = f.id ORDER BY sf.id DESC LIMIT 1) AS siat_codigo_emision
    FROM facturas f
    LEFT JOIN clientes c ON c.id = f.id_cliente
    LEFT JOIN usuarios u ON u.id = f.id_usuario
    WHERE (${estado}::text IS NULL OR f.estado = ${estado})
      AND (${desde}::text IS NULL OR (COALESCE(f.fecha_emision, f.fecha) - interval '4 hours')::date >= ${desde}::date)
      AND (${hasta}::text IS NULL OR (COALESCE(f.fecha_emision, f.fecha) - interval '4 hours')::date <= ${hasta}::date)
      AND (${like}::text IS NULL OR f.numero_factura ILIKE ${like} OR f.id::text ILIKE ${like} OR c.nombre ILIKE ${like} OR c.nit_ci ILIKE ${like} OR f.cliente_nombre ILIKE ${like} OR f.cliente_nit_ci ILIKE ${like})
    ORDER BY f.id DESC LIMIT 500`);

  const pad = (n: number) => String(n).padStart(6, "0");
  const facturas = rows.map((f) => {
    let tipoEnvio: string | null;
    if (f.estado === "PENDIENTE_SIAT") tipoEnvio = "OFFLINE";
    else tipoEnvio = f.siat_codigo_emision ? (MAPA_EMISION[Number(f.siat_codigo_emision)] ?? "OTRO") : null;

    let numero: string | null = String(f.numero_factura ?? "").trim() || null;
    if (!numero) {
      const esNotaVenta = !f.cuf && !f.estado_siat && f.estado !== "PENDIENTE_SIAT";
      if (esNotaVenta) numero = "NV-" + pad(Number(f.id));
      else {
        const n = Number(f.numero_factura_original) || Number(f.numero_factura_cafc) || 0;
        numero = n > 0 ? "F-" + pad(n) : null;
      }
    }
    return {
      id: f.id, cuf: f.cuf, fecha: f.fecha_emision ?? f.fecha,
      cliente_nombre: f.cliente_nombre, cliente_nit: f.cliente_nit,
      cliente_correo: f.cliente_correo, cliente_telefono: f.cliente_telefono,
      usuario_nombre: f.usuario_nombre, total: f.total, estado: f.estado, estado_siat: f.estado_siat,
      tipo_envio: tipoEnvio, numero_factura: numero, tipo_factura: f.tipo_factura_documento,
    };
  });
  return { success: true, facturas };
});
