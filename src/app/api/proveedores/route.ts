import { NextResponse } from "next/server";
import { asc, sql } from "drizzle-orm";
import { db } from "@/db";
import { proveedores } from "@/db/schema";
import { autorizar } from "@/lib/auth/guard";
import { auditar } from "@/lib/nucleo/auditar";
import { leerJson } from "@/lib/nucleo/http";
import { validarProveedor, valoresProv, NIT_REPETIDO, type DatosProv } from "@/lib/compras/proveedor";

export async function GET() {
  const a = await autorizar("compras_proveedores|compras_pedidos|compras_registrodecompra", "ver");
  if ("res" in a) return a.res;
  const rows = await db.select().from(proveedores).orderBy(asc(proveedores.nombreFiscal));
  return NextResponse.json({ proveedores: rows.map((p) => ({ id: p.id, tipo_documento: p.tipoDocumento, numero_documento: p.numeroDocumento, nit: p.numeroDocumento, nombre_fiscal: p.nombreFiscal, telefono: p.telefono, estado: p.estado, direccion: p.direccion, email: p.email, contacto: p.contacto })) });
}

export async function POST(req: Request) {
  const a = await autorizar("compras_proveedores", "crear");
  if ("res" in a) return a.res;
  const d = await leerJson<DatosProv>(req);
  const bad = validarProveedor(d);
  if (bad) return NextResponse.json(bad.body, { status: bad.status });
  const [dup] = await db.select({ id: proveedores.id }).from(proveedores).where(sql`upper(trim(${proveedores.numeroDocumento})) = ${d.numero_documento!.trim().toUpperCase()} AND ${proveedores.numeroDocumento} <> '0'`).limit(1);
  if (dup) return NextResponse.json(NIT_REPETIDO, { status: 422 });
  const [p] = await db.insert(proveedores).values(valoresProv(d)).returning();
  await auditar({ req, idUsuario: a.ok.usuario.id, modulo: "compras", tabla: "proveedores", registroId: p.id, operacion: "CREAR_PROVEEDOR", accion: "CREATE", despues: p });
  return NextResponse.json({ success: true, message: "Proveedor creado correctamente" });
}
