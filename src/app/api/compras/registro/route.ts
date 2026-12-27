import { NextResponse } from "next/server";
import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { detalleCompras, proveedores } from "@/db/schema";
import { autorizar } from "@/lib/auth/guard";
import { listar, suma } from "@/lib/compras/consultas";

export async function GET(req: Request) {
  const a = await autorizar("compras_pedidos|compras_registrodecompra|compras_proveedores|compras_informes_reportes", "ver");
  if ("res" in a) return a.res;
  try {
    const cs = await listar(new URL(req.url).searchParams, false);
    const ids = cs.map((c) => c.id);
    const det = ids.length ? await db.select({
      d: detalleCompras,
      nombre: sql<string>`(SELECT COALESCE(p."Nombre_comercial", p."Nombre_generico") FROM productos p WHERE p.id = ${detalleCompras.idProducto})`,
      marca: sql<string>`(SELECT m.nombre FROM productos p JOIN marca m ON m.id = p.id_marca WHERE p.id = ${detalleCompras.idProducto})`,
      barras: sql<string>`(SELECT p."Cod_barrras" FROM productos p WHERE p.id = ${detalleCompras.idProducto})`,
      lote: sql<string>`(SELECT l.numero_lote FROM lotes_medicamentos l WHERE l.id = ${detalleCompras.idLote})`,
      venc: sql<string>`(SELECT l.fecha_vencimiento::text FROM lotes_medicamentos l WHERE l.id = ${detalleCompras.idLote})`,
    }).from(detalleCompras).where(and(inArray(detalleCompras.idCompra, ids), eq(detalleCompras.activo, true))).orderBy(detalleCompras.id) : [];
    const provs = await db.select().from(proveedores);
    const pm = new Map(provs.map((p) => [p.id, p]));
    const out = cs.map((c) => {
      const p = c.idProveedor ? pm.get(c.idProveedor) : undefined;
      return {
        id: c.id, id_proveedor: c.idProveedor,
        nit_proveedor: c.nitProveedor ?? p?.numeroDocumento ?? "", razon_social: c.razonSocial ?? p?.nombreFiscal ?? "",
        nro_factura: c.nroFactura, fecha_factura: c.fechaFactura, codigo_autorizacion: c.codigoAutorizacion, nro_dui_dim: c.nroDuiDim ?? "0",
        nro_doc_proveedor: c.nroDocProveedor ?? "", tipo_cambio: Number(c.tipoCambio), con_factura: c.conFactura, glosa: c.glosa ?? "", codigo_control: c.codigoControl ?? "0",
        importe_total: Number(c.importeTotal), descuento: Number(c.descuento), gift_card: Number(c.giftCard), total: Number(c.importeTotal),
        // Columnas del libro de compras (Informes de compras). Sub total = importe menos lo que no da crédito fiscal.
        importe_ice: Number(c.importeIce), importe_iehd: Number(c.importeIehd), importe_ipj: Number(c.importeIpj), tasas: Number(c.tasas),
        otro_no_sujeto_credito_fiscal: Number(c.otroNoSujetoCreditoFiscal), importes_exentos: Number(c.importesExentos), importe_tasa_cero: Number(c.importeTasaCero),
        sub_total: Math.round((Number(c.importeTotal) - [c.importeIce, c.importeIehd, c.importeIpj, c.tasas, c.otroNoSujetoCreditoFiscal, c.importesExentos, c.importeTasaCero].reduce((s, v) => s + Number(v), 0)) * 100) / 100,
        estado: c.estado, estado_envio: c.estadoEnvio, created_at: c.createdAt?.toISOString() ?? null, fecha_vencimiento: c.fechaVencimiento,
        detalles: det.filter((x) => x.d.idCompra === c.id).map((x) => ({
          id: x.d.id, id_compra: x.d.idCompra, id_producto: x.d.idProducto, id_lote: x.d.idLote, producto_id: x.d.idProducto,
          nombre_producto: x.nombre || x.d.nombreProducto || "—SIN NOMBRE—", marca: x.marca ?? x.d.marca ?? "", codigo_barras: x.barras ?? x.d.codigoBarras ?? "",
          cantidad: x.d.cantidad, precio_unitario: Number(x.d.precioUnitario), precio_venta: Number(x.d.precioVenta),
          fecha_vencimiento: x.venc ?? x.d.fechaVencimiento, numero_lote: x.lote ?? x.d.numeroLote ?? "",
          lote_numero: x.lote ?? x.d.numeroLote ?? "", lote_vencimiento: x.venc ?? x.d.fechaVencimiento,
        })),
      };
    });
    const act = cs.filter((c) => c.estado === "ACTIVO");
    const imp = suma(act, "importeTotal");
    return NextResponse.json({ success: true, compras: out, totales: { total_facturas: act.length, importe: imp, descuentos: suma(act, "descuento"), credito_fiscal: Math.round(imp * 13) / 100 } });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: true, message: "Error al cargar compras", compras: [], totales: {} }, { status: 500 });
  }
}
void eq;
