import { NextResponse } from "next/server";
import net from "node:net";
import { autorizar } from "@/lib/auth/guard";
import { cfg, codificar, escposCotizacion } from "@/lib/reportes/escpos";

function enviarRed(host: string, port: number, datos: Uint8Array) {
  return new Promise<void>((ok, ko) => {
    const s = net.createConnection({ host, port, timeout: 5000 }, () => s.end(Buffer.from(datos), () => ok()));
    s.on("timeout", () => { s.destroy(); ko(new Error("tiempo de espera agotado")); });
    s.on("error", ko);
  });
}

/** Impresión directa de una cotización (red TCP, o ESC/POS en base64 para el agente local USB). */
export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const a = await autorizar("ventas_cotizacion", "ver");
  if ("res" in a) return a.res;
  const id = Number((await ctx.params).id);
  const esc = Number.isFinite(id) ? await escposCotizacion(id) : null;
  if (!esc) return NextResponse.json({ success: false, error: "Cotización no encontrada" }, { status: 404 });
  const datos = codificar(esc, (await cfg("invoice_thermal_charset", "CP437")).trim().toUpperCase());
  const b64 = Buffer.from(datos).toString("base64");
  const base = { printer_connection: await cfg("printer_connection_type", "usb"), printer_name: await cfg("printer_name"), ticket_width_mm: await cfg("invoice_ticket_width_mm", "80") };
  if (base.printer_connection === "network") {
    const host = await cfg("printer_host"), port = Number(await cfg("printer_port", "9100")) || 9100;
    if (!host) return NextResponse.json({ success: false, no_printer: true, error: "No hay IP de impresora configurada." });
    try { await enviarRed(host, port, datos); return NextResponse.json({ success: true, message: `Ticket enviado a ${host}:${port}`, ...base }); }
    catch (e) { return NextResponse.json({ success: false, error: `No se pudo conectar a ${host}:${port} — ${(e as Error).message}`, escpos_base64: b64, ...base }); }
  }
  return NextResponse.json({ success: true, local_agent: true, escpos_base64: b64, ...base });
}
