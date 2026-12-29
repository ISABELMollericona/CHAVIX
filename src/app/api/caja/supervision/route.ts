import { sql } from "drizzle-orm";
import { db } from "@/db";
import { con } from "@/lib/ventas/api";
import { r2, n } from "@/lib/ventas/comun";
import { devolucionesDeSesiones, SIN_DEVOLUCIONES } from "@/lib/ventas/efectos-factura";

/** Cajas abiertas con totales en vivo y resumen por sucursal. Solo administradores. */
export const GET = con("ventas_cajayarqueo", "ver", async (a) => {
  if (!a.usuario.esAdmin) return Response.json({ success: false, message: "No tiene permiso para ver todas las sucursales (Usuarios y Roles → Sucursales)." }, { status: 403 });
  const r = (await db.execute(sql`SELECT s.id, s.sucursal_id, s.fecha_apertura, s.monto_apertura::float AS monto_apertura, s.total_ingresos::float AS ing, s.total_egresos::float AS egr,
      u.nombre, u.apellidos, u.username, su.nombre AS sucursal,
      COALESCE(SUM(CASE WHEN f.estado <> 'ANULADA' THEN 1 ELSE 0 END),0)::int AS cantidad,
      COALESCE(SUM(CASE WHEN f.estado <> 'ANULADA' THEN f.total END),0)::float AS total,
      COALESCE(SUM(CASE WHEN f.estado <> 'ANULADA' THEN f.monto_qr END),0)::float AS qr,
      COALESCE(SUM(CASE WHEN f.estado = 'ANULADA' THEN 1 ELSE 0 END),0)::int AS cant_anuladas,
      COALESCE(SUM(CASE WHEN f.estado = 'ANULADA' THEN f.total END),0)::float AS total_anuladas
    FROM caja_sesiones s LEFT JOIN usuarios u ON u.id = s.id_usuario LEFT JOIN sucursales su ON su.id = s.sucursal_id LEFT JOIN facturas f ON f.id_caja_sesion = s.id
    WHERE s.estado = 'ABIERTA' GROUP BY s.id, u.id, su.id ORDER BY s.sucursal_id, s.fecha_apertura`)) as unknown as { rows: Record<string, any>[] }; // eslint-disable-line @typescript-eslint/no-explicit-any
  const devueltos = await devolucionesDeSesiones(r.rows.map((s) => Number(s.id)));
  const cajas = r.rows.map((s) => {
    const total = r2(n(s.total)), qr = r2(n(s.qr)), devuelto = devueltos.get(Number(s.id)) ?? SIN_DEVOLUCIONES;
    return {
      id: s.id, cajero: s.nombre ? `${s.nombre} ${s.apellidos ?? ""}`.trim() : "Sin usuario", usuario: s.username ?? null, sucursal_id: Number(s.sucursal_id),
      sucursal: s.sucursal ?? `Sucursal ${s.sucursal_id}`, fecha_apertura: s.fecha_apertura ? new Date(s.fecha_apertura).toISOString().slice(0, 16).replace("T", " ") : null,
      monto_apertura: r2(n(s.monto_apertura)), cantidad: s.cantidad, total, efectivo: r2(total - qr - devuelto.efectivo), qr: r2(qr - devuelto.qr), devoluciones: devuelto.total, cant_anuladas: s.cant_anuladas, total_anuladas: r2(n(s.total_anuladas)),
      esperado: r2(n(s.monto_apertura) + total + n(s.ing) - n(s.egr) - devuelto.total),
    };
  });
  const resumir = (g: typeof cajas) => ({
    cajas: g.length, cantidad: g.reduce((x, c) => x + c.cantidad, 0), total: r2(g.reduce((x, c) => x + c.total, 0)), efectivo: r2(g.reduce((x, c) => x + c.efectivo, 0)),
    qr: r2(g.reduce((x, c) => x + c.qr, 0)), cant_anuladas: g.reduce((x, c) => x + c.cant_anuladas, 0), total_anuladas: r2(g.reduce((x, c) => x + c.total_anuladas, 0)),
  });
  const ids = [...new Set(cajas.map((c) => c.sucursal_id))];
  return { success: true, cajas, por_sucursal: ids.map((id) => { const g = cajas.filter((c) => c.sucursal_id === id); return { sucursal_id: id, sucursal: g[0].sucursal, ...resumir(g) }; }), general: resumir(cajas) };
});
