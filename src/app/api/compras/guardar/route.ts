import { NextResponse } from "next/server";
import { autorizar } from "@/lib/auth/guard";
import { auditar } from "@/lib/nucleo/auditar";
import { leerJson } from "@/lib/nucleo/http";
import { crearCompra, type DatosCompra } from "@/lib/compras/servicio";
import { manejarCompra } from "@/lib/compras/http";
import { sucursalActiva } from "@/lib/nucleo/sucursal-activa";

export async function POST(req: Request) {
  const a = await autorizar("compras_registrodecompra", "crear");
  if ("res" in a) return a.res;
  const d = await leerJson<DatosCompra>(req);
  try {
    const r = await crearCompra(d, { id: a.ok.usuario.id, nombre: a.ok.usuario.nombre }, await sucursalActiva());
    await auditar({ req, idUsuario: a.ok.usuario.id, modulo: "compras", tabla: "compras", registroId: r.compra.id, operacion: "CREAR_COMPRA", accion: "CREATE", despues: { ...r.compra, articulos: d.articulos.length, movimientos: r.movimientos } });
    return NextResponse.json({ success: true, compra_id: r.compra.id, proveedor_id: r.proveedorId, proveedor_creado: r.proveedorCreado, movimientos: r.movimientos, message: "Compra registrada correctamente. Inventario actualizado." });
  } catch (e) { return manejarCompra(e); }
}
