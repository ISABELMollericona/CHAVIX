import { inArray } from "drizzle-orm";
import { db } from "@/db";
import { configuraciones } from "@/db/schema";

export type DatosEmpresa = { nombre: string; nit: string; direccion: string; ciudad: string; telefono: string; sucursal: string; logo: string; decimales: number; nombresNegrita: boolean };

/** Datos del negocio leídos de `configuraciones` (como Configuracion::obtener en print-document.blade.php). */
export async function datosEmpresa(): Promise<DatosEmpresa> {
  const claves = ["empresa_nombre", "empresa_nit", "empresa_direccion", "empresa_ciudad", "empresa_telefono", "empresa_sucursal", "invoice_logo_path", "invoice_decimal_places", "invoice_product_names_bold"];
  const filas = await db.select({ c: configuraciones.clave, v: configuraciones.valor }).from(configuraciones).where(inArray(configuraciones.clave, claves));
  const m = new Map(filas.map((f) => [f.c, f.v ?? ""]));
  const g = (k: string, d = "") => (m.get(k) ?? "") || d;
  const suc = g("empresa_sucursal", "0");
  const dec = parseInt(g("invoice_decimal_places", "2"), 10);
  return {
    nombre: g("empresa_nombre", "CHAVIX"), nit: g("empresa_nit"), direccion: g("empresa_direccion"), ciudad: g("empresa_ciudad"), telefono: g("empresa_telefono"),
    sucursal: suc === "0" ? "Casa Matriz" : "Sucursal " + suc, logo: g("invoice_logo_path").replace(/^public\//, ""),
    decimales: Number.isFinite(dec) ? dec : 2, nombresNegrita: ["1", "true"].includes(g("invoice_product_names_bold", "0")),
  };
}
