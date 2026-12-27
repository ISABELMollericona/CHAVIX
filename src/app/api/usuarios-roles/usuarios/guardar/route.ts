import { NextResponse } from "next/server";
import { and, eq, ne, sql } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { db } from "@/db";
import { usuarios, roles } from "@/db/schema";
import { autorizar } from "@/lib/auth/guard";
import { auditar } from "@/lib/nucleo/auditar";
import { leerJson, validacion, filled } from "@/lib/nucleo/http";
import { Politica, denegarGestion } from "@/lib/nucleo/politica";

type Body = Record<string, string | number | null | undefined>;

export async function POST(req: Request) {
  const b = await leerJson<Body>(req);
  const id = filled(b.id) ? Number(b.id) : null;
  const accion = id ? "editar" : "crear";
  const a = await autorizar("usuariosyroles", accion);
  if ("res" in a) return a.res;
  const op = a.ok.usuario;

  // ── Validación (idéntica a UsuariosRolesController::guardarUsuario) ──
  const errors: Record<string, string[]> = {};
  const nombre = String(b.nombre ?? "").trim();
  const email = String(b.email ?? "").trim();
  if (!nombre) errors.nombre = ["El campo nombre es obligatorio."];
  else if (nombre.length > 100) errors.nombre = ["El campo nombre no debe ser mayor a 100 caracteres."];
  if (!email) errors.email = ["El campo email es obligatorio."];
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = ["El campo email debe ser una dirección de correo válida."];
  else if (email.length > 100) errors.email = ["El campo email no debe ser mayor a 100 caracteres."];
  // Opcionales: se guardan sin espacios sobrantes; vacío = NULL. El CI solo es obligatorio al crear (contraseña por defecto).
  const opc = (k: string) => String(b[k] ?? "").trim() || null;
  const apellidos = opc("apellidos"), ci = opc("ci"), username = opc("username"), telefono = opc("telefono");
  if (!id && !ci) errors.ci = ["El campo CI es obligatorio para usuarios nuevos."];
  for (const [campo, valor, max] of [["apellidos", apellidos, 100], ["ci", ci, 20], ["username", username, 80], ["telefono", telefono, 20]] as const)
    if (valor && valor.length > max) errors[campo] = [`El campo ${campo} no debe ser mayor a ${max} caracteres.`];
  // Correo y username únicos sin distinguir mayúsculas (se usan para iniciar sesión).
  // Solo se comprueba al crear o si cambian, para no bloquear la edición de repetidos ya existentes.
  const [previo] = id ? await db.select({ email: usuarios.email, username: usuarios.username, idRol: usuarios.idRol }).from(usuarios).where(eq(usuarios.id, id)) : [];
  const repetido = async (columna: typeof usuarios.email | typeof usuarios.username, valor: string) => {
    const igual = sql`lower(trim(${columna})) = ${valor.toLowerCase()}`;
    return (await db.select({ id: usuarios.id }).from(usuarios).where(id ? and(igual, ne(usuarios.id, id)) : igual).limit(1)).length > 0;
  };
  const cambio = (nuevo: string, viejo?: string | null) => nuevo.toLowerCase() !== (viejo ?? "").trim().toLowerCase();
  if (!errors.email && cambio(email, previo?.email) && (await repetido(usuarios.email, email)))
    errors.email = ["El email ya ha sido registrado."];
  if (!errors.username && username && cambio(username, previo?.username) && (await repetido(usuarios.username, username)))
    errors.username = ["El username ya está en uso."];
  let nuevoRol: typeof roles.$inferSelect | undefined;
  if (!filled(b.id_rol)) errors.id_rol = ["El campo id rol es obligatorio."];
  else {
    [nuevoRol] = await db.select().from(roles).where(eq(roles.id, Number(b.id_rol)));
    if (!nuevoRol) errors.id_rol = ["El id rol seleccionado es inválido."];
    else if (nuevoRol.estado === 0 && nuevoRol.id !== previo?.idRol) errors.id_rol = ["El rol seleccionado está inactivo."];
  }
  if (filled(b.password) && (String(b.password).length < 8 || String(b.password).length > 100))
    errors.password = [String(b.password).length < 8 ? "La contraseña debe tener al menos 8 caracteres." : "La contraseña no debe ser mayor a 100 caracteres."];
  if (Object.keys(errors).length) return validacion(errors);

  const estadoPedido = String(b.estado ?? "1");
  if (id && id === op.id && estadoPedido === "0")
    return NextResponse.json({ ok: false, message: "No puedes inactivar tu propio usuario." }, { status: 422 });

  const pol = new Politica(op);
  let actual: typeof usuarios.$inferSelect | undefined;
  let cambiaRol = true;
  let rolAnterior: number | null = null;
  if (id) {
    [actual] = await db.select().from(usuarios).where(eq(usuarios.id, id));
    if (!actual) return NextResponse.json({ message: "Usuario no encontrado." }, { status: 404 });
    if (!(await pol.puedeGestionarUsuario(actual))) return denegarGestion("No tienes privilegios para modificar a este usuario.", op.id);
    cambiaRol = Number(b.id_rol) !== actual.idRol;
    if (cambiaRol && actual.id === op.id) return denegarGestion("No puedes cambiar tu propio rol.", op.id);
    if ((cambiaRol || estadoPedido === "0") && (await pol.esUltimoAdminActivo(actual)))
      return NextResponse.json({ ok: false, message: "No se puede quitar o inactivar al último administrador activo." }, { status: 422 });
    rolAnterior = actual.idRol;
  }
  if (cambiaRol && nuevoRol && !(await pol.rolAsignable(nuevoRol)))
    return denegarGestion("No puedes asignar un rol con privilegios superiores a los tuyos.", op.id);

  const campos = {
    nombre, apellidos, ci, username,
    email, telefono, idRol: Number(b.id_rol), estado: b.estado === undefined || b.estado === null || b.estado === "" ? 1 : Number(b.estado),
    updatedAt: new Date(),
  };
  const passwordPlano = filled(b.password) ? String(b.password) : !id ? ci : null;
  const password = passwordPlano ? await bcrypt.hash(passwordPlano, 10) : undefined;

  let user: typeof usuarios.$inferSelect;
  if (id) {
    [user] = await db.update(usuarios).set({ ...campos, ...(password ? { password } : {}) }).where(eq(usuarios.id, id)).returning();
  } else {
    [user] = await db.insert(usuarios).values({ ...campos, password: password ?? (await bcrypt.hash(crypto.randomUUID(), 10)) }).returning();
  }

  await auditar({
    req, idUsuario: op.id, modulo: "usuariosyroles", tabla: "usuarios", registroId: user.id,
    operacion: id ? "EDITAR_USUARIO" : "CREAR_USUARIO", accion: id ? "UPDATE" : "CREATE",
    antes: id ? { id_rol: rolAnterior } : undefined,
    despues: { username: user.username, id_rol: user.idRol, estado: user.estado, contrasena_modificada: filled(b.password) },
  });

  return NextResponse.json({
    ok: true, msg: id ? "Usuario actualizado correctamente" : "Usuario creado correctamente",
    usuario: { id: user.id, nombre: user.nombre, apellidos: user.apellidos, ci: user.ci, username: user.username, email: user.email, telefono: user.telefono, id_rol: user.idRol, estado: user.estado },
  });
}
