export const TIPOS = ["NIT", "CI", "CEX", "PASAPORTE", "OD"];
export type DatosProv = { tipo_documento?: string; numero_documento?: string; nombre_fiscal?: string; telefono?: string | null; estado?: string; direccion?: string | null; email?: string | null; contacto?: string | null };

export function validarDocumento(tipo: string, num: string): string[] {
  const e: string[] = [];
  if (!num.trim()) return ["El número de documento es obligatorio."];
  if (tipo === "NIT" && !/^\d{5,15}$/.test(num.trim())) e.push("El NIT debe tener solo dígitos (5 a 15).");
  if (tipo === "CI" && !/^[0-9A-Za-z-]{4,15}$/.test(num.trim())) e.push("El CI no tiene un formato válido.");
  return e;
}
/** null = válido; si no, respuesta 422 en el formato del original. */
export function validarProveedor(d: DatosProv): { status: number; body: object } | null {
  const err: Record<string, string[]> = {};
  if (!d.tipo_documento) err.tipo_documento = ["El campo tipo documento es obligatorio."];
  if (!d.numero_documento) err.numero_documento = ["El campo número documento es obligatorio."];
  if (!d.nombre_fiscal) err.nombre_fiscal = ["El campo nombre fiscal es obligatorio."];
  if (d.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(d.email)) err.email = ["El campo email debe ser una dirección válida."];
  if (Object.keys(err).length) return { status: 422, body: { message: Object.values(err)[0][0], errors: err } };
  if (!TIPOS.includes(d.tipo_documento!)) return { status: 422, body: { success: false, message: `Tipo de documento '${d.tipo_documento}' no es válido. Tipos permitidos: ${TIPOS.join(", ")}` } };
  const ev = validarDocumento(d.tipo_documento!, d.numero_documento!);
  if (ev.length) return { status: 422, body: { success: false, message: "Documento inválido", errores: ev } };
  return null;
}
export const valoresProv = (d: DatosProv) => ({
  tipoDocumento: d.tipo_documento!, numeroDocumento: d.numero_documento!.toUpperCase(), nombreFiscal: d.nombre_fiscal!, telefono: d.telefono || null,
  estado: d.estado || "ACTIVO", direccion: d.direccion || null, email: d.email || null, contacto: d.contacto || null,
});
