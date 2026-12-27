import { con } from "@/lib/ventas/api";
import { q, sql } from "@/lib/siat/db";
import { ejecutar, validarRecibidos } from "@/lib/siat/solucionador";
import { filaConfig, renovarCufd } from "@/lib/siat/credenciales";
import { enviarPaquete, generarPaquete, vigente } from "@/lib/siat/paquetes";

export const maxDuration = 300;

/** «Solucionar todo»: repara la base, renueva el CUFD si venció, registra ventanas, arma y ENVÍA paquetes al SIAT. */
export const POST = con("impuestos|ventas_facturacion", "editar", async (a, req) => {
  const pasos: string[] = [];
  const paso = async (nombre: string, fn: () => Promise<string>) => { try { pasos.push(`${nombre}: ${await fn()}`); } catch (e) { pasos.push(`${nombre}: ${(e as Error).message}`); } };
  await paso("Reparación local", async () => `${(await ejecutar(true)).resumen.reparados} registro(s) reparado(s)`);
  await paso("CUFD", async () => {
    // punto de venta de la configuración activa (antes fijo en 0: "sin configuración para el punto de venta 0")
    const [act] = await q<{ pv: number | null }>(sql`SELECT codigo_punto_venta AS pv FROM siat_config WHERE activo = true ORDER BY id DESC LIMIT 1`);
    const f = await filaConfig(Number(act?.pv ?? 0));
    if (!f) return `sin configuración para el punto de venta ${act?.pv ?? 0}`;
    if (f.cufd && f.fechaVigenciaCufd && f.fechaVigenciaCufd.getTime() > Date.now()) return "vigente";
    return (await renovarCufd(f, a.usuario.id)).mensaje;
  });
  await paso("Recibidos y eventos", async () => { const v = await validarRecibidos(); return `${v.paquetesValidados.length} paquete(s) validado(s), ${v.ventanas.length} evento(s) registrado(s)`; });
  await paso("Paquetes nuevos", async () => {
    // generarPaquete toma TODAS las pendientes del sector/punto de venta: solo se arma si un mismo evento las cubre a todas.
    const grupos = await q<{ sector: number; pv: number; id_evento: number | null }>(sql`WITH p AS (
        SELECT COALESCE(codigo_documento_sector,1) AS sector, COALESCE(codigo_punto_venta,0) AS pv, created_at FROM siat_facturas
        WHERE codigo_emision = 2 AND estado_general = 'pendiente' AND paquete_id IS NULL AND ${vigente})
      SELECT g.sector, g.pv, (SELECT e.id FROM siat_eventos e WHERE e.codigo_recepcion IS NOT NULL AND e.fecha_inicio_evento <= g.desde AND COALESCE(e.fecha_fin_evento, now()) >= g.hasta ORDER BY e.id DESC LIMIT 1) AS id_evento
      FROM (SELECT sector, pv, min(created_at) AS desde, max(created_at) AS hasta FROM p GROUP BY sector, pv) g`);
    let n = 0; const errores: string[] = [];
    for (const g of grupos) {
      if (!g.id_evento) { errores.push(`sector ${g.sector} PV ${g.pv}: ningún evento registrado cubre todas sus facturas; genérelo a mano en Contingencias`); continue; }
      const r = await generarPaquete({ idEvento: Number(g.id_evento), sector: Number(g.sector), pv: Number(g.pv), idUsuario: a.usuario.id, req });
      if (r.success) n++; else errores.push(r.error);
    }
    return `${n} generado(s)${errores.length ? " — " + errores.join("; ") : ""}`;
  });
  await paso("Envío", async () => {
    const ps = await q<{ id: number }>(sql`SELECT id FROM siat_paquetes WHERE estado_paquete = 'pendiente' AND codigo_recepcion IS NULL AND COALESCE(notas,'') <> 'masiva' ORDER BY id`);
    const res: string[] = [];
    for (const p of ps) { const r = await enviarPaquete(Number(p.id), { idUsuario: a.usuario.id, req }); res.push(`#${p.id} ${r.success ? "aceptado" : r.error}`); }
    return res.length ? res.join("; ") : "no había paquetes por enviar";
  });
  return { success: true, pasos, ...(await ejecutar(false)) };
});
