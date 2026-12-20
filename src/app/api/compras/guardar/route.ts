import { NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { autorizar } from "@/lib/auth/guard";
import { auditar } from "@/lib/nucleo/auditar";
import { leerJson } from "@/lib/nucleo/http";
import { crearCompra, type DatosCompra } from "@/lib/compras/servicio";
import { manejarCompra } from "@/lib/compras/http";

const recientes = new Map<string, number>(); // huella anti doble envío (mejor esfuerzo por instancia)

export async function POST(req: Request) {
  const a = await autorizar("compras_registrodecompra", "crear");
  if ("res" in a) return a.res;
  const d = await leerJson<DatosCompra>(req);
  const huella = `${a.ok.usuario.id}:` + createHash("md5").update(JSON.stringify([d.nit_proveedor, d.razon_social, d.nro_factura, d.fecha_factura, d.total, d.articulos])).digest("hex");
  const ahora = Date.now();
  for (const [k, t] of recientes) if (ahora - t > 15000) recientes.delete(k);
  if (recientes.has(huella))
    return NextResponse.json({ success: false, code: "DUPLICATE_TRANSACTION", message: "Esta compra ya se está registrando o se registró hace unos segundos. Revise el listado antes de volver a guardarla." }, { status: 409 });
  recientes.set(huella, ahora);
  try {
    const r = await crearCompra(d, { id: a.ok.usuario.id, nombre: a.ok.usuario.nombre });
    await auditar({ req, idUsuario: a.ok.usuario.id, modulo: "compras", tabla: "compras", registroId: r.compra.id, operacion: "CREAR_COMPRA", accion: "CREATE", despues: { ...r.compra, articulos: d.articulos.length, movimientos: r.movimientos } });
    return NextResponse.json({ success: true, compra_id: r.compra.id, proveedor_id: r.proveedorId, proveedor_creado: r.proveedorCreado, movimientos: r.movimientos, message: "Compra registrada correctamente. Inventario actualizado." });
  } catch (e) { recientes.delete(huella); return manejarCompra(e); }
}
