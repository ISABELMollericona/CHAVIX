// "PAS" es el código de pasaporte del original; "PASAPORTE" se sigue aceptando por los registros creados en esta app.
export const TIPOS = ["NIT", "CI", "CEX", "PAS", "PASAPORTE", "OD"];
export type DatosProv = { tipo_documento?: string; numero_documento?: string; nombre_fiscal?: string; telefono?: string | null; estado?: string; direccion?: string | null; email?: string | null; contacto?: string | null };

export function validarDocumento(tipo: string, num: string): string[] {
  const e: string[] = [];
  if (!num.trim()) return ["El número de documento es obligatorio."];
  // Mismas reglas que TipoDocumentoService del sistema original (Laravel).
  const reglas: Record<string, [RegExp, string]> = {
    NIT: [/^\d{7,13}$/, "El NIT debe tener solo dígitos (7 a 13)."],
    CI: [/^\d{7,10}$/, "El CI debe tener solo dígitos (7 a 10)."],
    CEX: [/^[A-Za-z0-9-]{3,20}$/, "El CEX no tiene un formato válido (3 a 20)."],
    PASAPORTE: [/^[A-Za-z0-9]{5,20}$/, "El pasaporte no tiene un formato válido (5 a 20)."],
    PAS: [/^[A-Za-z0-9]{5,20}$/, "El pasaporte no tiene un formato válido (5 a 20)."],
    OD: [/^[A-Za-z0-9-]{1,15}$/, "El documento no tiene un formato válido (hasta 15)."],
  };
  const r = reglas[tipo];
  if (r && !r[0].test(num.trim())) e.push(r[1]);
  return e;
}
/** null = válido; si no, respuesta 422 en el formato del original. */
export function validarProveedor(d: DatosProv): { status: number; body: object } | null {
  const err: Record<string, string[]> = {};
  if (!d.tipo_documento) err.tipo_documento = ["El campo tipo documento es obligatorio."];
  if (!d.numero_documento) err.numero_documento = ["El campo número documento es obligatorio."];
  if (!d.nombre_fiscal) err.nombre_fiscal = ["El campo nombre fiscal es obligatorio."];
  if (d.email?.trim() && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(d.email.trim())) err.email = ["El campo email debe ser una dirección válida."];
  const largos = { numero_documento: 50, nombre_fiscal: 200, telefono: 50, direccion: 300, email: 150, contacto: 200 } as const;
  for (const [k, max] of Object.entries(largos)) if (String(d[k as keyof DatosProv] ?? "").length > max) err[k] = [`El campo ${k.replace("_", " ")} admite máximo ${max} caracteres.`];
  if (d.estado && d.estado !== "ACTIVO" && d.estado !== "INACTIVO") err.estado = ["El estado no es válido."];
  if (d.nombre_fiscal && !d.nombre_fiscal.trim()) err.nombre_fiscal = ["El campo nombre fiscal es obligatorio."];
  if (Object.keys(err).length) return { status: 422, body: { message: Object.values(err)[0][0], errors: err } };
  if (!TIPOS.includes(d.tipo_documento!)) return { status: 422, body: { success: false, message: `Tipo de documento '${d.tipo_documento}' no es válido. Tipos permitidos: ${TIPOS.join(", ")}` } };
  const ev = validarDocumento(d.tipo_documento!, d.numero_documento!);
  if (ev.length) return { status: 422, body: { success: false, message: ev[0], errores: ev } };
  return null;
}
export const NIT_REPETIDO = { success: false, message: "Ya existe un proveedor con ese número de documento." };
/** Recorta espacios; un opcional que queda vacío se guarda como NULL. */
const opcional = (v?: string | null) => v?.trim() || null;
export const valoresProv = (d: DatosProv) => ({
  tipoDocumento: d.tipo_documento!, numeroDocumento: d.numero_documento!.trim().toUpperCase(), nombreFiscal: d.nombre_fiscal!.trim(), telefono: opcional(d.telefono),
  estado: d.estado || "ACTIVO", direccion: opcional(d.direccion), email: opcional(d.email), contacto: opcional(d.contacto),
});
