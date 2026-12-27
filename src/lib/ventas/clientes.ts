import { eq, or, and, ilike, desc, sql } from "drizzle-orm";
import { db } from "@/db";
import { clientes } from "@/db/schema";
import { VentaError, validarDocumento, TIPOS_DOCUMENTO } from "./comun";
import { mapearTipoDocumento } from "@/lib/siat/reglas-cliente";

export const apiCliente = (c: typeof clientes.$inferSelect) => ({
  id: c.id, tipo_documento: c.tipoDocumento, nit_ci: c.nitCi, nit_verificado: c.nitVerificado, complemento: c.complemento, nombre: c.nombre,
  correo: c.correo, telefono: c.telefono, estado: c.estado, created_at: c.createdAt, updated_at: c.updatedAt,
});

const colMap = { tipo_documento: clientes.tipoDocumento, nit_ci: clientes.nitCi, complemento: clientes.complemento, nombre: clientes.nombre, correo: clientes.correo, telefono: clientes.telefono, estado: clientes.estado };

export async function listar(p: { columna?: string | null; buscar?: string | null; estado?: string | null }) {
  const conds = [];
  const b = p.buscar?.trim();
  if (p.columna && b && p.columna in colMap) conds.push(ilike(colMap[p.columna as keyof typeof colMap], p.columna === "estado" ? `${b}%` : `%${b}%`));
  else if (b) conds.push(or(ilike(clientes.nitCi, `%${b}%`), ilike(clientes.nombre, `%${b}%`), ilike(clientes.complemento, `%${b}%`), ilike(clientes.telefono, `%${b}%`), ilike(clientes.correo, `%${b}%`), ilike(clientes.tipoDocumento, `%${b}%`)));
  if (p.estado) conds.push(eq(clientes.estado, p.estado));
  const rows = await db.select().from(clientes).where(conds.length ? and(...conds) : undefined).orderBy(desc(clientes.id));
  return rows.map(apiCliente);
}

function validarCorreo(correo: string) {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) throw new VentaError("El correo no tiene un formato válido.");
}

export async function guardar(d: Record<string, any>, puedeEstado = true) { // eslint-disable-line @typescript-eslint/no-explicit-any
  // mayúsculas antes de validar: OD solo admite A-Z y el documento se guarda en mayúsculas
  const tipo = String(d.tipo_documento ?? ""), nit = String(d.nit_ci ?? "").trim().toUpperCase(), nombre = String(d.nombre ?? "").trim();
  if (!tipo || !nit || nit.length > 20 || !nombre || nombre.length > 255) throw new VentaError("Datos inválidos: tipo_documento, nit_ci (máx. 20) y nombre (máx. 255) son obligatorios.");
  if (!(tipo in TIPOS_DOCUMENTO)) throw new VentaError(`Tipo de documento '${tipo}' no es válido. Tipos permitidos: ${Object.keys(TIPOS_DOCUMENTO).join(", ")}`);
  const v = validarDocumento(tipo, nit);
  if (!v.valido) throw new VentaError("Documento inválido: " + v.errores.join(" "), 422, undefined, { errores: v.errores });
  for (const [campo, max] of [["complemento", 50], ["telefono", 30], ["correo", 100]] as const)
    if (String(d[campo] ?? "").length > max) throw new VentaError(`El campo ${campo} admite máximo ${max} caracteres.`);
  const estado: string | undefined = d.estado ?? undefined;
  if (estado !== undefined && estado !== "ACTIVO" && estado !== "INACTIVO") throw new VentaError("Estado no válido.");
  const data = {
    tipoDocumento: tipo, nitCi: nit, complemento: d.complemento ? String(d.complemento).trim().toUpperCase() : null, nombre: nombre.toUpperCase(),
    telefono: d.telefono ?? null, correo: d.correo ?? null, updatedAt: new Date(),
  };
  try {
    if (d.id) {
      const [antes] = await db.select().from(clientes).where(eq(clientes.id, Number(d.id)));
      if (!antes) throw new VentaError("Cliente no encontrado", 404);
      // un correo antiguo mal escrito no impide editar otros datos
      if (data.correo && data.correo !== antes.correo) validarCorreo(data.correo);
      if (estado && estado !== antes.estado && !puedeEstado) throw new VentaError("No tiene permiso para activar o inactivar clientes", 403, "PERMISO_DENEGADO");
      const [c] = await db.update(clientes).set({ ...data, estado }).where(eq(clientes.id, Number(d.id))).returning();
      return { cliente: c, antes, nuevo: false };
    }
    if (data.correo) validarCorreo(data.correo);
    const [c] = await db.insert(clientes).values({ ...data, estado: estado ?? "ACTIVO" }).returning();
    return { cliente: c, antes: null, nuevo: true };
  } catch (e) {
    if (e instanceof VentaError) throw e;
    // drizzle envuelve el error de Postgres: el código viene en `cause`
    const pg = (e as { cause?: { code?: string } }).cause ?? (e as { code?: string });
    if (pg.code === "23505") throw new VentaError("Error: el número de documento ya está registrado.", 409);
    throw e;
  }
}

export async function cambiarEstado(id: number, estado: "ACTIVO" | "INACTIVO") {
  const [antes] = await db.select().from(clientes).where(eq(clientes.id, id));
  if (!antes) throw new VentaError("Error: cliente no encontrado", 404);
  await db.update(clientes).set({ estado, updatedAt: new Date() }).where(eq(clientes.id, id));
  return antes;
}

export async function buscarPorCi(nitCi: string, tipo?: string | null) {
  const [c] = await db.select().from(clientes).where(eq(sql`upper(${clientes.nitCi})`, nitCi.trim().toUpperCase())).limit(1);
  if (!c) return { found: false };
  if (c.estado !== "ACTIVO") return { found: false, conflicto_tipo_documento: true, mensaje: `El cliente ${c.nombre} está inactivado. Actívelo en Ventas → Clientes.` };
  if (tipo && tipo.trim() !== "" && mapearTipoDocumento(tipo) !== mapearTipoDocumento(c.tipoDocumento))
    return { found: false, conflicto_tipo_documento: true, mensaje: `Este número ya está registrado como ${c.tipoDocumento} (cliente: ${c.nombre}), no como ${tipo}.` };
  return { found: true, cliente: apiCliente(c) };
}

export async function buscar(q: string) {
  if (!q.trim()) return [];
  const rows = await db.select().from(clientes).where(and(eq(clientes.estado, "ACTIVO"), or(ilike(clientes.nitCi, `%${q.trim()}%`), ilike(clientes.nombre, `%${q.trim()}%`)))).orderBy(clientes.nombre).limit(30);
  return rows.map((c) => ({ id: c.id, nit_ci: c.nitCi, nombre: c.nombre, correo: c.correo, tipo_documento: c.tipoDocumento, complemento: c.complemento }));
}

/** ClientController::registrar (alta rápida desde el POS). */
export async function registrar(d: Record<string, any>) { // eslint-disable-line @typescript-eslint/no-explicit-any
  const tipo = String(d.tipo_documento ?? "CI").trim(), nit = String(d.nit_ci ?? "").trim().toUpperCase(), nombre = String(d.nombre ?? "").trim().toUpperCase();
  if (!nit) throw new VentaError("El número de documento es obligatorio");
  if (!nombre) throw new VentaError("El nombre es obligatorio");
  const v = validarDocumento(tipo, nit);
  if (!v.valido) throw new VentaError("Documento inválido: " + v.errores.join(" "), 422, undefined, { errores: v.errores });
  const [ex] = await db.select().from(clientes).where(eq(clientes.nitCi, nit)).limit(1);
  if (ex) throw new VentaError("El número de documento ya está registrado. Cliente: " + ex.nombre, 409, undefined, { cliente_existente: apiCliente(ex) });
  try {
    const [c] = await db.insert(clientes).values({ tipoDocumento: tipo, nitCi: nit, nombre, correo: String(d.correo ?? "").trim() || null, complemento: String(d.complemento ?? "").trim().toUpperCase() || null }).returning();
    return c;
  } catch (e) {
    // registro simultáneo del mismo documento (carrera entre el SELECT y el INSERT): responder 409 con el cliente existente, no 500
    const [ya] = await db.select().from(clientes).where(eq(clientes.nitCi, nit)).limit(1);
    if (ya) throw new VentaError("El número de documento ya está registrado. Cliente: " + ya.nombre, 409, undefined, { cliente_existente: apiCliente(ya) });
    throw e;
  }
}
