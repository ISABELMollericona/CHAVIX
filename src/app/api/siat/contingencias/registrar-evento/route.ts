/* eslint-disable @typescript-eslint/no-explicit-any */
import { con } from "@/lib/ventas/api";
import { q, sql } from "@/lib/siat/db";
import { vigente } from "@/lib/siat/paquetes";
import { iniciarEvento } from "@/lib/siat/eventos";
import { cufdCongelado, estaFueraDeLinea, obtener, simulandoDesconexion } from "@/lib/siat/modo-emision";

export const maxDuration = 60;

/**
 * Registra un evento significativo en el SIN. Acepta el cuerpo de la cabecera/Configuraciones
 * ({ codigo_motivo, codigo_punto_venta?, origen? }) y el del panel SIAT ({ codigo_evento, pv, inicio, fin }).
 * Si no llega la ventana se deduce como en Laravel: desde la factura fuera de línea pendiente más antigua
 * (o desde que se entró en contingencia) hasta ahora, con el CUFD congelado al entrar.
 * Con el Modo Inspección activo solo se acepta desde el simulador (origen "inspeccion"): el auto-ciclo de la cabecera se rechaza.
 */
export const POST = con("impuestos|ventas_facturacion", "crear", async (a, req) => {
  const b = (await req.json().catch(() => ({}))) as Record<string, any>;
  if ((await simulandoDesconexion()) && b.origen !== "inspeccion")
    return Response.json({ success: false, error: "Modo Inspección activo: el evento solo se registra desde el simulador de Configuraciones." }, { status: 409 });
  const codigo = Number(b.codigo_evento ?? b.codigo_motivo);
  if (!Number.isInteger(codigo) || codigo < 1 || codigo > 7) return Response.json({ success: false, error: "Código de motivo inválido (debe ser 1-7)" }, { status: 422 });

  // Lo escrito por el usuario se valida antes de guardar o de llamar al SIN
  const fecha = (v: unknown) => (v ? new Date(String(v)) : null);
  const ini = fecha(b.inicio), hasta = fecha(b.fin);
  const malo = (error: string) => Response.json({ success: false, error }, { status: 422 });
  if ((ini && isNaN(ini.getTime())) || (hasta && isNaN(hasta.getTime()))) return malo("Fecha de inicio o fin inválida");
  if (ini && ini.getTime() >= (hasta?.getTime() ?? Date.now())) return malo(hasta ? "El fin debe ser posterior al inicio" : "El inicio no puede estar en el futuro");
  if (String(b.descripcion ?? "").trim().length > 255) return malo("La descripción admite hasta 255 caracteres");

  const fuera = await estaFueraDeLinea();
  const congelado = fuera ? await cufdCongelado() : null;
  const pvPedido = b.pv ?? b.codigo_punto_venta;
  const pv = pvPedido !== undefined && pvPedido !== null && pvPedido !== "" ? Number(pvPedido) : (congelado?.codigoPuntoVenta ?? 0);

  const fin = b.fin ? new Date(b.fin) : new Date();
  let inicio = b.inicio ? new Date(b.inicio) : null;
  if (!inicio || isNaN(inicio.getTime())) {
    const [p] = await q<{ ini: string | null }>(sql`SELECT min(coalesce(fecha_generacion_cuf, created_at)) AS ini FROM siat_facturas
      WHERE codigo_emision = 2 AND estado_general = 'pendiente' AND paquete_id IS NULL AND ${vigente} AND coalesce(codigo_punto_venta, 0) = ${pv}`);
    const desde = fuera ? await obtener("siat_modo_desde") : "";
    inicio = p?.ini ? new Date(p.ini) : desde ? new Date(desde) : new Date(fin.getTime() - 60_000); // una ventana de duración cero la rechaza el SIN [981]
    if (inicio.getTime() >= fin.getTime()) inicio = new Date(fin.getTime() - 60_000);
  }
  const cufdEvento = congelado && congelado.codigoPuntoVenta === pv ? congelado.cufd : undefined;
  const r = await iniciarEvento({ codigoEvento: codigo, descripcion: b.descripcion, pv, inicio, fin, cufdEvento, idUsuario: a.usuario.id, req });
  return Response.json(r, { status: r.success ? 200 : 422 });
});
