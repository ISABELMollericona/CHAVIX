import { NextResponse } from "next/server";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { roles, rolPermiso, permisos, modulos } from "@/db/schema";
import { autorizar } from "@/lib/auth/guard";
import { auditar } from "@/lib/nucleo/auditar";
import { etiqueta, idsSensibles } from "@/lib/nucleo/catalogo-permisos";
import { leerJson } from "@/lib/nucleo/http";
import { Politica, denegarGestion } from "@/lib/nucleo/politica";

export async function POST(req: Request, ctx: { params: Promise<{ idRol: string }> }) {
  const a = await autorizar("usuariosyroles", "editar");
  if ("res" in a) return a.res;
  const op = a.ok.usuario;
  const idRol = Number((await ctx.params).idRol);
  const [rol] = await db.select().from(roles).where(eq(roles.id, idRol));
  if (!rol) return NextResponse.json({ message: "Rol no encontrado." }, { status: 404 });
  const pol = new Politica(op);
  if (!(await pol.puedeEditarRol(rol))) return denegarGestion("No tienes privilegios para modificar los permisos de este rol.", op.id);

  // La matriz envía formulario con claves "permisos[]"; leerJson solo conservaría "permisos".
  let b: { permisos?: unknown; confirmar_privilegios?: unknown };
  if ((req.headers.get("content-type") ?? "").includes("form")) {
    const fd = await req.formData();
    b = { permisos: [...fd.getAll("permisos[]"), ...fd.getAll("permisos")], confirmar_privilegios: fd.get("confirmar_privilegios") };
  } else b = await leerJson(req);
  if (b.permisos != null && !Array.isArray(b.permisos)) return NextResponse.json({ message: "El campo permisos debe ser un arreglo.", errors: { permisos: ["El campo permisos debe ser un arreglo."] } }, { status: 422 });
  const seleccionados = [...new Set(((b.permisos as unknown[]) ?? []).map((x) => Math.trunc(Number(x))).filter((n) => Number.isFinite(n)))];

  // Solo se reemplazan los permisos que la matriz muestra (activos de módulos activos).
  const vis = await db.select({ id: permisos.id }).from(permisos).innerJoin(modulos, eq(modulos.id, permisos.idModulo)).where(and(eq(permisos.estado, 1), eq(modulos.estado, 1)));
  const delOp = new Set(await pol.permisosDelOperador());
  const editables = vis.map((v) => v.id).filter((i) => delOp.has(i));
  if (seleccionados.some((i) => !delOp.has(i))) return denegarGestion("No puedes otorgar permisos que no posees.", op.id);

  const vigentes = and(eq(rolPermiso.idRol, idRol), eq(rolPermiso.activo, 1));
  const actuales = (await db.select({ id: rolPermiso.idPermiso }).from(rolPermiso).where(vigentes)).map((x) => x.id);
  const sens = new Set(await idsSensibles());
  const nuevosSens = seleccionados.filter((i) => !actuales.includes(i) && sens.has(i));
  const confirmar = b.confirmar_privilegios === true || b.confirmar_privilegios === 1 || b.confirmar_privilegios === "1" || b.confirmar_privilegios === "true";
  if (nuevosSens.length && !confirmar) {
    return NextResponse.json({
      ok: false, requiere_confirmacion: true, message: "Se van a otorgar privilegios sensibles; confirme la operacion.",
      sensibles: await Promise.all(nuevosSens.map(etiqueta)),
    }, { status: 422 });
  }
  const invalidos = seleccionados.filter((i) => !editables.includes(i));
  if (invalidos.length) return NextResponse.json({ ok: false, message: "Se enviaron permisos inexistentes o inactivos: " + invalidos.join(", ") }, { status: 422 });

  // neon-http no tiene transacciones interactivas: db.batch ejecuta ambas sentencias de forma atómica.
  // No se borra nada: lo desmarcado queda inactivo y lo marcado se inserta o se reactiva.
  const baja = editables.length ? db.update(rolPermiso).set({ activo: 0 }).where(and(eq(rolPermiso.idRol, idRol), inArray(rolPermiso.idPermiso, editables))) : null;
  const alta = seleccionados.length ? db.insert(rolPermiso).values(seleccionados.map((idPermiso) => ({ idRol, idPermiso })))
    .onConflictDoUpdate({ target: [rolPermiso.idRol, rolPermiso.idPermiso], set: { activo: 1 } }) : null;
  if (baja && alta) await db.batch([baja, alta]);
  else if (baja) await baja;
  else if (alta) await alta;

  const total = (await db.select({ id: rolPermiso.idPermiso }).from(rolPermiso).where(vigentes)).length;
  await auditar({
    req, idUsuario: op.id, modulo: "usuariosyroles", tabla: "rol_permiso", registroId: idRol, operacion: "ASIGNAR_PERMISOS",
    despues: {
      rol: rol.nombre, total_permisos: total, ids_otorgados: seleccionados.filter((i) => !actuales.includes(i)),
      ids_retirados: actuales.filter((i) => !seleccionados.includes(i) && editables.includes(i)), sensibles_otorgados: nuevosSens,
    },
  });
  return NextResponse.json({ ok: true, msg: `Permisos guardados correctamente para "${rol.nombre}"`, total });
}
