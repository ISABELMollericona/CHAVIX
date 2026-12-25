import { eq, or, and, ilike, desc, sql } from "drizzle-orm";
import { db } from "@/db";
import { clientes } from "@/db/schema";
import { VentaError, validarDocumento, TIPOS_DOCUMENTO } from "./comun";
import { mapearTipoDocumento } from "@/lib/siat/reglas-cliente";

export const apiCliente = (c: typeof clientes.$inferSelect) => ({
  id: c.id, tipo_documento: c.tipoDocumento, nit_ci: c.nitCi, nit_verificado: c.nitVerificado, complemento: c.complemento, nombre: c.nombre,
  correo: c.correo, telefono: c.telefono, estado: c.estado, created_at: c.createdAt, updated_at: c.updatedAt,
});

const colMap = { tipo_documento: clientes.tipoDocumento, nit_ci: clientes.nitCi, complemento: clientes.complemento, nombre: clientes.nombre, telefono: clientes.telefono, estado: clientes.estado };

export async function listar(p: { columna?: string | null; buscar?: string | null; estado?: string | null }) {
  const conds = [];
  const b = p.buscar?.trim();
  if (p.columna && b && p.columna in colMap) conds.push(ilike(colMap[p.columna as keyof typeof colMap], `%${b}%`));
  else if (b) conds.push(or(ilike(clientes.nitCi, `%${b}%`), ilike(clientes.nombre, `%${b}%`), ilike(clientes.complemento, `%${b}%`), ilike(clientes.telefono, `%${b}%`), ilike(clientes.tipoDocumento, `%${b}%`)));
  if (p.estado) conds.push(eq(clientes.estado, p.estado));
  const rows = await db.select().from(clientes).where(conds.length ? and(...conds) : undefined).orderBy(desc(clientes.id));
  return rows.map(apiCliente);
}

export async function guardar(d: Record<string, any>) { // eslint-disable-line @typescript-eslint/no-explicit-any
  const tipo = String(d.tipo_documento ?? ""), nit = String(d.nit_ci ?? ""), nombre = String(d.nombre ?? "");
  if (!tipo || !nit || nit.length > 20 || !nombre || nombre.length > 255) throw new VentaError("Datos inválidos: tipo_documento, nit_ci (máx. 20) y nombre (máx. 255) son obligatorios.");
  if (!(tipo in TIPOS_DOCUMENTO)) throw new VentaError(`Tipo de documento '${tipo}' no es válido. Tipos permitidos: ${Object.keys(TIPOS_DOCUMENTO).join(", ")}`);
  const v = validarDocumento(tipo, nit);
  if (!v.valido) throw new VentaError("Documento inválido: " + v.errores.join(" "), 422, undefined, { errores: v.errores });
  for (const [campo, max] of [["complemento", 50], ["telefono", 30], ["correo", 100]] as const)
    if (String(d[campo] ?? "").length > max) throw new VentaError(`El campo ${campo} admite máximo ${max} caracteres.`);
  const data = {
    tipoDocumento: tipo, nitCi: nit.toUpperCase(), complemento: d.complemento ?? null, nombre: nombre.toUpperCase(),
    telefono: d.telefono ?? null, correo: d.correo ?? null, estado: d.estado ?? "ACTIVO", updatedAt: new Date(),
  };
  try {
    if (d.id) {
      const [antes] = await db.select().from(clientes).where(eq(clientes.id, Number(d.id)));
      if (!antes) throw new VentaError("Cliente no encontrado", 404);
      const [c] = await db.update(clientes).set(data).where(eq(clientes.id, Number(d.id))).returning();
      return { cliente: c, antes, nuevo: false };
    }
    const [c] = await db.insert(clientes).values(data).returning();
    return { cliente: c, antes: null, nuevo: true };
  } catch (e) {
    if (e instanceof VentaError) throw e;
    if (String((e as { message?: string }).message).includes("clientes_nit_ci_uq") || (e as { code?: string }).code === "23505") throw new VentaError("Error: el número de documento ya está registrado.", 409);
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
  const [c] = await db.select().from(clientes).where(eq(clientes.nitCi, nitCi.trim())).limit(1);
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
  const tipo = String(d.tipo_documento ?? "CI").trim(), nit = String(d.nit_ci ?? "").trim(), nombre = String(d.nombre ?? "").trim();
  if (!nit) throw new VentaError("El número de documento es obligatorio");
  if (!nombre) throw new VentaError("El nombre es obligatorio");
  const v = validarDocumento(tipo, nit);
  if (!v.valido) throw new VentaError("Documento inválido: " + v.errores.join(" "), 422, undefined, { errores: v.errores });
  const [ex] = await db.select().from(clientes).where(eq(clientes.nitCi, nit)).limit(1);
  if (ex) throw new VentaError("El número de documento ya está registrado. Cliente: " + ex.nombre, 409, undefined, { cliente_existente: apiCliente(ex) });
  try {
    const [c] = await db.insert(clientes).values({ tipoDocumento: tipo, nitCi: nit, nombre, correo: String(d.correo ?? "").trim() || null, complemento: String(d.complemento ?? "").trim() || null }).returning();
    return c;
  } catch (e) {
    // registro simultáneo del mismo documento (carrera entre el SELECT y el INSERT): responder 409 con el cliente existente, no 500
    const [ya] = await db.select().from(clientes).where(eq(clientes.nitCi, nit)).limit(1);
    if (ya) throw new VentaError("El número de documento ya está registrado. Cliente: " + ya.nombre, 409, undefined, { cliente_existente: apiCliente(ya) });
    throw e;
  }
}
