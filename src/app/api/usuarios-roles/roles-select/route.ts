import { NextResponse } from "next/server";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { roles } from "@/db/schema";
import { autorizar } from "@/lib/auth/guard";

export async function GET() {
  const a = await autorizar("usuariosyroles", "ver");
  if ("res" in a) return a.res;
  return NextResponse.json(await db.select({ id: roles.id, nombre: roles.nombre }).from(roles).where(eq(roles.estado, 1)).orderBy(asc(roles.nombre)));
}
