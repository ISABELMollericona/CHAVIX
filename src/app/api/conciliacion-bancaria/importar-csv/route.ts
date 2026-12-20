import { db } from "@/db";
import { movimientosBancarios } from "@/db/schema";
import { registrarAuditoria } from "@/lib/audit";
import { conAcceso, json, err } from "@/lib/finanzas/http";

function csv(texto: string): string[][] {
  const filas: string[][] = []; let f: string[] = [], c = "", q = false;
  for (let i = 0; i < texto.length; i++) {
    const ch = texto[i];
    if (q) { if (ch === '"') { if (texto[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += ch; }
    else if (ch === '"') q = true; else if (ch === ",") { f.push(c); c = ""; }
    else if (ch === "\n" || ch === "\r") { if (ch === "\r" && texto[i + 1] === "\n") i++; f.push(c); c = ""; if (f.length > 1 || f[0] !== "") filas.push(f); f = []; }
    else c += ch;
  }
  if (c !== "" || f.length) { f.push(c); filas.push(f); }
  return filas;
}
function fecha(s: string): string {
  const m = s.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  const d = new Date(s); if (isNaN(+d)) throw new Error("Fecha inválida: " + s);
  return d.toISOString().slice(0, 10);
}

export const POST = (req: Request) => conAcceso("finanzas_conciliacion_bancaria", "crear", async ({ usuario }) => {
  const fd = await req.formData();
  const archivo = fd.get("archivo"), cuenta = String(fd.get("numero_cuenta") ?? "");
  if (!(archivo instanceof File) || !cuenta) return err("Archivo CSV y número de cuenta son obligatorios", 422, "error");
  try {
    const filas = csv(await archivo.text()).slice(1);
    let contador = 0;
    for (const r of filas) {
      if (r.length < 5) continue;
      await db.insert(movimientosBancarios).values({ numeroTransaccion: r[0], numeroCuenta: cuenta, descripcion: r[1], monto: String(parseFloat(r[2]) || 0),
        tipo: r[3].toUpperCase(), fechaMovimiento: fecha(r[4]), fechaRegistro: new Date() });
      contador++;
    }
    await registrarAuditoria({ idUsuario: usuario.id, modulo: "finanzas", tabla: "movimientos_bancarios", registroId: 0, accion: "CREATE", despues: { operacion: "IMPORTAR_CSV", cuenta, contador }, req });
    return json({ success: true, mensaje: `Se importaron ${contador} movimientos`, contador });
  } catch (e) { return err("Error al importar: " + (e instanceof Error ? e.message : ""), 422, "error"); }
});
