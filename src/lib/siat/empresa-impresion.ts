import { q, sql } from "./db";
/** Datos del negocio para impresión (configuraciones: empresa_*, invoice_*). */
export async function datosEmpresaImpresion() {
  const rows = await q<{ clave: string; valor: string | null }>(sql`SELECT clave, valor FROM configuraciones WHERE clave IN
    ('empresa_nombre','empresa_nit','empresa_direccion','empresa_ciudad','empresa_telefono','empresa_sucursal','invoice_decimal_places','invoice_footer_text','invoice_ticket_width_mm')`);
  const m = new Map(rows.map((r) => [r.clave, r.valor ?? ""]));
  const g = (k: string, d = "") => m.get(k) || d;
  const dec = parseInt(g("invoice_decimal_places", "2"), 10);
  return { nombre: g("empresa_nombre", "CHAVIX"), nit: g("empresa_nit"), direccion: g("empresa_direccion"), ciudad: g("empresa_ciudad"), telefono: g("empresa_telefono"),
    sucursalNumero: g("empresa_sucursal", "0"), decimales: Number.isFinite(dec) ? dec : 2, footer: g("invoice_footer_text"), anchoMm: Number(g("invoice_ticket_width_mm", "80")) || 80 };
}
