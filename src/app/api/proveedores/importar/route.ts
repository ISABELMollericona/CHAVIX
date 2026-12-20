import { NextResponse } from "next/server";
import { db } from "@/db";
import { proveedores } from "@/db/schema";
import { autorizar } from "@/lib/auth/guard";
import { auditar } from "@/lib/nucleo/auditar";
import { TIPOS, validarDocumento } from "@/lib/compras/proveedor";

function csv(t: string): string[][] {
  const sep = t.split("\n", 1)[0].includes(";") ? ";" : ",";
  const out: string[][] = []; let f = "", r: string[] = [], q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true;
    else if (c === sep) { r.push(f); f = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && t[i + 1] === "\n") i++; r.push(f); f = ""; if (r.some((x) => x.trim())) out.push(r); r = []; }
    else f += c;
  }
  r.push(f); if (r.some((x) => x.trim())) out.push(r);
  return out;
}

/** Carga CSV: columnas tipo_documento, numero_documento, nombre_fiscal, telefono, email, direccion, contacto, estado. */
export async function POST(req: Request) {
  const a = await autorizar("compras_proveedores", "crear");
  if ("res" in a) return a.res;
  const fd = await req.formData().catch(() => null);
  const f = fd?.get("archivo");
  if (!(f instanceof File)) return NextResponse.json({ success: false, message: "Seleccione un archivo CSV." }, { status: 422 });
  const filas = csv((await f.text()).replace(/^﻿/, ""));
  if (filas.length < 2) return NextResponse.json({ success: false, message: "El archivo no tiene filas." }, { status: 422 });
  const cab = filas[0].map((x) => x.trim().toLowerCase().replace(/\s+/g, "_"));
  const col = (r: string[], ...n: string[]) => { for (const k of n) { const i = cab.indexOf(k); if (i >= 0) return (r[i] ?? "").trim(); } return ""; };
  const vals = []; const errores: string[] = [];
  const existentes = new Set((await db.select({ n: proveedores.numeroDocumento }).from(proveedores)).map((x) => x.n));
  for (const [i, r] of filas.slice(1).entries()) {
    const tipo = (col(r, "tipo_documento", "tipo") || "NIT").toUpperCase(), num = col(r, "numero_documento", "numero", "nit").toUpperCase(), nom = col(r, "nombre_fiscal", "nombre", "razon_social");
    if (!nom || !num || !TIPOS.includes(tipo) || validarDocumento(tipo, num).length) { errores.push(`Fila ${i + 2}: datos inválidos`); continue; }
    if (existentes.has(num)) { errores.push(`Fila ${i + 2}: ya existe el documento ${num}`); continue; }
    existentes.add(num);
    vals.push({ tipoDocumento: tipo, numeroDocumento: num, nombreFiscal: nom, telefono: col(r, "telefono") || null, email: col(r, "email") || null, direccion: col(r, "direccion") || null, contacto: col(r, "contacto") || null, estado: (col(r, "estado") || "ACTIVO").toUpperCase() });
  }
  if (vals.length) await db.insert(proveedores).values(vals);
  await auditar({ req, idUsuario: a.ok.usuario.id, modulo: "compras", tabla: "proveedores", registroId: 0, operacion: "IMPORTAR_PROVEEDORES_CSV", accion: "CREATE", despues: { importados: vals.length, omitidos: errores.length } });
  return NextResponse.json({ success: true, message: `Importados ${vals.length} proveedor(es).${errores.length ? " Omitidos: " + errores.slice(0, 5).join("; ") : ""}`, importados: vals.length, errores });
}
