import { and, eq, inArray, notInArray } from "drizzle-orm";
import { db } from "@/db";
import { sucursales, sucursalUsuario, configuraciones } from "@/db/schema";
import { filled } from "./http";
import { CFG_MODO_ACCESO } from "./sucursales-modo";

export async function modoAcceso() {
  const [c] = await db.select({ v: configuraciones.valor }).from(configuraciones).where(eq(configuraciones.clave, CFG_MODO_ACCESO));
  return c?.v === "libre" ? "libre" : "asignacion";
}

/**
 * Deja asignados a la sucursal los usuarios `ids`. No borra: a quien se quita se le inactiva la asignación y a quien
 * vuelve se le reactiva la misma fila. `predeterminada` = los que abren esta sucursal por defecto (null: no se toca).
 */
export async function asignarUsuarios(id: number, ids: number[], predeterminada: number[] | null) {
  const enSucursal = eq(sucursalUsuario.sucursalId, id);
  const ahora = new Date();
  const quitar = db.update(sucursalUsuario).set({ activo: false, predeterminada: false, updatedAt: ahora })
    .where(and(enSucursal, eq(sucursalUsuario.activo, true), ids.length ? notInArray(sucursalUsuario.usuarioId, ids) : undefined));
  if (!ids.length) { await quitar; return; }
  await db.batch([quitar, db.insert(sucursalUsuario).values(ids.map((usuarioId) => ({ usuarioId, sucursalId: id })))
    .onConflictDoUpdate({ target: [sucursalUsuario.usuarioId, sucursalUsuario.sucursalId], set: { activo: true, updatedAt: ahora } })]);
  if (!predeterminada) return;
  const pred = ids.filter((u) => predeterminada.includes(u));
  await db.update(sucursalUsuario).set({ predeterminada: false, updatedAt: ahora }).where(and(enSucursal, inArray(sucursalUsuario.usuarioId, ids)));
  if (!pred.length) return;
  // Una sola sucursal predeterminada por usuario.
  await db.update(sucursalUsuario).set({ predeterminada: false, updatedAt: ahora }).where(inArray(sucursalUsuario.usuarioId, pred));
  await db.update(sucursalUsuario).set({ predeterminada: true, updatedAt: ahora }).where(and(enSucursal, inArray(sucursalUsuario.usuarioId, pred)));
}

const TIPOS = ["SUCURSAL", "ALMACEN"];

export async function validarSucursal(b: Record<string, unknown>, id?: number) {
  const errors: Record<string, string[]> = {};
  const nombre = String(b.nombre ?? "").trim();
  if (!nombre) errors.nombre = ["El campo nombre es obligatorio."];
  else if (nombre.length > 100) errors.nombre = ["El campo nombre no debe ser mayor a 100 caracteres."];
  else {
    const dup = (await db.select({ id: sucursales.id }).from(sucursales).where(eq(sucursales.nombre, nombre))).filter((x) => x.id !== id);
    if (dup.length) errors.nombre = ["El nombre ya ha sido registrado."];
  }
  const tipo = filled(b.tipo) ? String(b.tipo) : "SUCURSAL";
  if (!TIPOS.includes(tipo)) errors.tipo = ["El tipo seleccionado es inválido."];
  let codigo: number | null = null;
  if (tipo !== "ALMACEN") {
    if (!filled(b.codigo_sin)) errors.codigo_sin = ["Una sucursal necesita su código SIN (el del Padrón del SIN). Si no factura, regístrela como almacén."];
    else {
      codigo = Number(b.codigo_sin);
      if (!Number.isInteger(codigo) || codigo < 0 || codigo > 9999) errors.codigo_sin = ["El código SIN debe ser un entero entre 0 y 9999."];
      else if ((await db.select({ id: sucursales.id }).from(sucursales).where(eq(sucursales.codigoSin, codigo))).some((x) => x.id !== id))
        errors.codigo_sin = ["Ya existe una sucursal con ese código SIN."];
    }
  }
  const texto = (k: "direccion" | "telefono" | "municipio", max: number) => {
    const t = String(b[k] ?? "").trim();
    if (t.length > max) errors[k] = [`El campo ${k} no debe ser mayor a ${max} caracteres.`];
    return t || null;
  };
  const direccion = texto("direccion", 200), telefono = texto("telefono", 30), municipio = texto("municipio", 100);
  if (Object.keys(errors).length) return { errors } as const;
  return {
    datos: {
      nombre, tipo, codigoSin: tipo === "ALMACEN" ? null : codigo,
      direccion, telefono, municipio,
    },
  } as const;
}
