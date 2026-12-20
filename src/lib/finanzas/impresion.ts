import { notFound, redirect } from "next/navigation";
import { getPermisos } from "@/lib/auth/usuario";

/** Verifica sesión y permiso `ver` (middleware permiso:finanzas,ver) y devuelve el usuario. */
export async function requerirVer(modulo: string) {
  const { usuario, can } = await getPermisos();
  if (!usuario) redirect("/login");
  if (!can(modulo, "ver")) notFound();
  return usuario;
}
export const idParam = async (p: Promise<{ id: string }>) => { const id = Number((await p).id); if (!id) notFound(); return id; };
