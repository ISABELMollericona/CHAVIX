import { NextResponse } from "next/server";
import { and, eq, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import { roles } from "@/db/schema";
import { autorizar } from "@/lib/auth/guard";
import { auditar } from "@/lib/nucleo/auditar";
import { filled, leerJson, validacion } from "@/lib/nucleo/http";
import { Politica, denegarGestion, esNombreAdminReservado } from "@/lib/nucleo/politica";

export async function POST(req: Request) {
  const b = await leerJson(req);
  const id = filled(b.id) ? Number(b.id) : null;
  const a = await autorizar("usuariosyroles", id ? "editar" : "crear");
  if ("res" in a) return a.res;
  const op = a.ok.usuario;
  const pol = new Politica(op);

  const nombre = String(b.nombre ?? "").trim();
  let actual: typeof roles.$inferSelect | undefined;
  if (id) {
    [actual] = await db.select().from(roles).where(eq(roles.id, id));
    if (!actual) return NextResponse.json({ message: "Rol no encontrado." }, { status: 404 });
  }
  // Solo un administrador crea/renombra roles con nombre reservado.
  if (esNombreAdminReservado(nombre) && !op.esAdmin) return denegarGestion(`El nombre "${nombre}" esta reservado para administradores.`, op.id);
  if (actual && !(await pol.puedeEditarRol(actual))) return denegarGestion("No tienes privilegios para modificar este rol.", op.id);

  if (!nombre) return validacion({ nombre: ["El campo nombre es obligatorio."] });
  if (nombre.length > 50) return validacion({ nombre: ["El campo nombre no debe ser mayor a 50 caracteres."] });
  if (!(actual && actual.nombre.trim().toLowerCase() === nombre.toLowerCase())) {
    const dup = await db.select({ id: roles.id }).from(roles)
      .where(id ? and(sql`lower(trim(${roles.nombre})) = ${nombre.toLowerCase()}`, ne(roles.id, id)) : sql`lower(trim(${roles.nombre})) = ${nombre.toLowerCase()}`).limit(1);
    if (dup.length) return validacion({ nombre: [`Ya existe un rol con el nombre "${nombre}".`] });
  }

  const estado = b.estado === undefined || b.estado === null || b.estado === "" ? 1 : Number(b.estado);
  const descripcion = String(b.descripcion ?? "").trim() || null;
  if (descripcion && descripcion.length > 255) return validacion({ descripcion: ["El campo descripción no debe ser mayor a 255 caracteres."] });
  const vals = { nombre, descripcion, estado, updatedAt: new Date() };
  const [rol] = actual
    ? await db.update(roles).set(vals).where(eq(roles.id, actual.id)).returning()
    : await db.insert(roles).values({ ...vals, esAdmin: false }).returning();

  await auditar({ req, idUsuario: op.id, modulo: "usuariosyroles", tabla: "roles", registroId: rol.id, operacion: id ? "EDITAR_ROL" : "CREAR_ROL", accion: id ? "UPDATE" : "CREATE",
    antes: actual ? { nombre: actual.nombre } : undefined, despues: { nombre: rol.nombre, estado: rol.estado } });
  return NextResponse.json({ ok: true, msg: id ? "Rol actualizado" : "Rol creado correctamente", rol });
}
