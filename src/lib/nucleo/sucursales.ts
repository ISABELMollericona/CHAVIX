import { eq } from "drizzle-orm";
import { db } from "@/db";
import { sucursales, configuraciones } from "@/db/schema";
import { filled } from "./http";
import { CFG_MODO_ACCESO } from "./sucursales-modo";

export async function modoAcceso() {
  const [c] = await db.select({ v: configuraciones.valor }).from(configuraciones).where(eq(configuraciones.clave, CFG_MODO_ACCESO));
  return c?.v === "libre" ? "libre" : "asignacion";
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
  if (Object.keys(errors).length) return { errors } as const;
  return {
    datos: {
      nombre, tipo, codigoSin: tipo === "ALMACEN" ? null : codigo,
      direccion: (b.direccion as string) || null, telefono: (b.telefono as string) || null, municipio: (b.municipio as string) || null,
    },
  } as const;
}
