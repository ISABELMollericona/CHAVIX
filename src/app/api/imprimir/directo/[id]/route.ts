import { NextResponse } from "next/server";
import net from "node:net";
import { autorizar } from "@/lib/auth/guard";
import { cfg, codificar, escposFactura } from "@/lib/reportes/escpos";


function enviarRed(host: string, port: number, datos: Uint8Array) {
  return new Promise<void>((ok, ko) => {
    const s = net.createConnection({ host, port, timeout: 5000 }, () => s.end(Buffer.from(datos), () => ok()));
    s.on("timeout", () => { s.destroy(); ko(new Error("tiempo de espera agotado (110)")); });
    s.on("error", (e) => ko(e));
  });
}

/** Impresión directa: red (TCP 9100) desde el servidor; USB no es posible en serverless, se devuelve el ESC/POS (base64) para el agente local. */
export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const a = await autorizar("ventas_facturacion|ventas_historial", "ver");
  if ("res" in a) return a.res;
  const id = Number((await ctx.params).id);
  const r = Number.isFinite(id) ? await escposFactura(id) : null;
  if (!r) return NextResponse.json({ success: false, error: "Factura no encontrada" });
  const datos = codificar(r.esc, (await cfg("invoice_thermal_charset", "CP437")).trim().toUpperCase());
  const tipo = await cfg("printer_connection_type", "usb");
  if (tipo === "network") {
    const host = await cfg("printer_host"), port = Number(await cfg("printer_port", "9100")) || 9100;
    if (!host) return NextResponse.json({ success: false, no_printer: true, error: "No hay IP de impresora configurada. Ve a Configuraciones → Impresora." });
    try { await enviarRed(host, port, datos); return NextResponse.json({ success: true, message: `Ticket enviado a ${host}:${port}` }); }
    catch (e) { return NextResponse.json({ success: false, error: `No se pudo conectar a ${host}:${port} — ${(e as Error).message}`, escpos_base64: Buffer.from(datos).toString("base64") }); }
  }
  const nombre = await cfg("printer_name");
  if (!nombre) return NextResponse.json({ success: false, no_printer: true, error: "No hay impresora configurada. Ve a Configuraciones → Impresora y selecciona tu impresora." });
  return NextResponse.json({ success: true, local_agent: true, printer_name: nombre, escpos_base64: Buffer.from(datos).toString("base64"), message: "ESC/POS generado; envíelo a la impresora USB desde el equipo local." });
}
