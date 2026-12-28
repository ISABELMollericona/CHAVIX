import { sql } from "drizzle-orm";
import { db } from "@/db";
import { usuarios } from "@/db/schema";

/** Verdadero solo en una instalación nueva, sin ningún usuario (ni siquiera inactivo). */
export async function sinUsuarios() {
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(usuarios);
  return n === 0;
}
