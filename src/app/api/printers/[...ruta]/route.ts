import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { autorizar } from "@/lib/auth/guard";
import { filas } from "@/lib/reportes/q";
import { cfg, guardarCfg, codificar, escposFactura } from "@/lib/reportes/escpos";
import { registrarAuditoria } from "@/lib/audit";

type Ctx = { params: Promise<{ ruta: string[] }> };
const J = (d: object, status = 200) => NextResponse.json(d, { status });

async function lista(): Promise<Record<string, unknown>[]> {
  try { return JSON.parse(await cfg("printers_config", "[]")) || []; } catch { return []; }
}

export async function GET(_req: Request, ctx: Ctx) {
  const { ruta } = await ctx.params;
  const k = ruta.join("/");
  const mod = k === "detectar-sistema" ? "configuraciones" : k.startsWith("factura/") ? "ventas_facturacion" : "ventas_facturacion|configuraciones";
  const a = await autorizar(mod, "ver");
  if ("res" in a) return a.res;
  try {
    if (k === "config") return J(await lista());
    if (k === "available") { const p = await lista(); return J({ printers: p, default: p.find((x) => x.default) ?? null }); }
    if (k === "detectar-sistema") return J({ success: true, printers: [], message: "La detección de impresoras del sistema no está disponible en el servidor; configure la impresora manualmente." });
    if (k === "ultima-factura") {
      const [f] = await filas(sql`SELECT id, fecha, fecha_emision, created_at FROM facturas ORDER BY id DESC LIMIT 1`);
      if (!f) return J({ success: false, error: "No hay facturas registradas para imprimir." }, 404);
      return J({ success: true, id: Number(f.id), fecha: f.fecha_emision ?? f.fecha ?? f.created_at });
    }
    if (k === "ultima-factura/ticket") {
      const [f] = await filas(sql`SELECT id FROM facturas ORDER BY id DESC LIMIT 1`);
      if (!f) return J({ success: false, error: "No hay facturas registradas para imprimir." }, 404);
      const r = await escposFactura(Number(f.id));
      const txt = r ? Buffer.from(codificar(r.esc, "CP437")).toString("latin1").replace(/[\x00-\x09\x0b-\x1f]/g, "") : "";
      return new NextResponse(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>@media screen and (max-width:1023.98px){pre{max-width:100%!important;overflow-x:auto;box-sizing:border-box}}</style><pre style="font:12px monospace;width:42ch">${txt.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</pre>`, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
    }
    const m = k.match(/^factura\/(\d+)$/);
    if (m) {
      const [f] = await filas(sql`SELECT f.id, f.created_at, f.total, f.descuento_tipo, f.descuento_valor, c.nombre, c.nit_ci FROM facturas f LEFT JOIN clientes c ON c.id=f.id_cliente WHERE f.id=${Number(m[1])}`);
      if (!f) return J({ error: "Factura no encontrada" }, 404);
      const ps = await filas(sql`SELECT p."Nombre_comercial" AS nombre, d.cantidad, d.precio_unitario, d.subtotal FROM detalle_factura d LEFT JOIN productos p ON p.id=d.id_producto WHERE d.id_factura=${f.id}`);
      const d = new Date(f.created_at);
      return J({ factura: { id: f.id, fecha: d.toLocaleDateString("es-BO"), hora: d.toTimeString().slice(0, 5), cliente: f.nombre ?? "Consumidor Final", nit_ci: f.nit_ci ?? "S/N", total: f.total,
        descuento_tipo: f.descuento_tipo, descuento_valor: f.descuento_valor, nombres_productos_negrita: true, productos: ps } });
    }
  } catch (e) { console.error(e); return J({ error: "Error interno" }, 500); }
  return J({ message: "No encontrado" }, 404);
}

export async function POST(req: Request, ctx: Ctx) {
  const { ruta } = await ctx.params;
  if (ruta.join("/") !== "config/save") return J({ message: "No encontrado" }, 404);
  const a = await autorizar("configuraciones", "editar");
  if ("res" in a) return a.res;
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  if (!b.name || !["usb", "network", "serial"].includes(String(b.type))) return J({ message: "Datos inválidos", errors: { name: ["requerido"], type: ["usb|network|serial"] } }, 422);
  if (b.host && !/^(\d{1,3}\.){3}\d{1,3}$/.test(String(b.host))) return J({ message: "host debe ser una IP válida" }, 422);
  if (b.port != null && b.port !== "" && !(Number(b.port) >= 1 && Number(b.port) <= 65535)) return J({ message: "port inválido" }, 422);
  try {
    const ps = await lista();
    const nuevo = { name: b.name, type: b.type, path: b.path ?? null, host: b.host ?? null, port: b.port ?? null, default: !!b.default };
    if (nuevo.default) ps.forEach((p) => { p.default = false; });
    const i = ps.findIndex((p) => p.name === nuevo.name);
    if (i >= 0) ps[i] = nuevo; else ps.push(nuevo);
    await guardarCfg("printers_config", JSON.stringify(ps));
    await registrarAuditoria({ idUsuario: a.ok.usuario.id, modulo: "configuraciones", tabla: "configuraciones", registroId: "printers_config", accion: "ACTUALIZAR", despues: nuevo, req });
    return J({ success: true, message: "Impresora guardada" });
  } catch (e) { return J({ success: false, error: (e as Error).message }, 500); }
}
