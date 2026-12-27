import { db } from "@/db";
import { movimientosBancarios } from "@/db/schema";
import { registrarAuditoria } from "@/lib/audit";
import { conAcceso, json, err, mensajeBase } from "@/lib/finanzas/http";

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
  const t = s.trim(), dmy = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  const iso = dmy ? `${dmy[3]}-${dmy[2].padStart(2, "0")}-${dmy[1].padStart(2, "0")}` : t;
  const d = new Date(iso + "T00:00:00Z");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso) || isNaN(+d) || d.toISOString().slice(0, 10) !== iso) throw new Error(`Fecha inválida: "${t}" (use DD/MM/AAAA o AAAA-MM-DD)`);
  return iso;
}

export const POST = (req: Request) => conAcceso("finanzas_conciliacion_bancaria", "crear", async ({ usuario }) => {
  const fd = await req.formData();
  const archivo = fd.get("archivo"), cuenta = String(fd.get("numero_cuenta") ?? "").trim();
  if (!(archivo instanceof File) || !cuenta) return err("Archivo CSV y número de cuenta son obligatorios", 422, "error");
  try {
    const filas = csv(await archivo.text()).slice(1);
    // Primero se validan todas las filas y se insertan juntas: o entran todas o ninguna.
    const nuevos = filas.map((r, i) => {
      const fila = `Fila ${i + 2}`;
      if (r.length < 5) throw new Error(`${fila}: faltan columnas`);
      const [transaccion, descripcion, monto, tipo] = [r[0].trim(), r[1].trim(), Number(r[2].trim()), r[3].trim().toUpperCase()];
      if (!transaccion || !descripcion) throw new Error(`${fila}: la transacción y la descripción son obligatorias`);
      if (!(monto > 0)) throw new Error(`${fila}: monto inválido "${r[2]}" (use punto decimal, sin separador de miles)`);
      if (tipo !== "DEPOSITO" && tipo !== "RETIRO") throw new Error(`${fila}: el tipo debe ser DEPOSITO o RETIRO`);
      return { numeroTransaccion: transaccion, numeroCuenta: cuenta, descripcion, monto: String(monto), tipo, fechaMovimiento: fecha(r[4]), fechaRegistro: new Date() };
    });
    if (!nuevos.length) throw new Error("El archivo no tiene movimientos");
    await db.insert(movimientosBancarios).values(nuevos); // una sola sentencia: es atómica
    const contador = nuevos.length;
    await registrarAuditoria({ idUsuario: usuario.id, modulo: "finanzas", tabla: "movimientos_bancarios", registroId: 0, accion: "CREATE", despues: { operacion: "IMPORTAR_CSV", cuenta, contador }, req });
    const fechas = nuevos.map((x) => x.fechaMovimiento).sort();
    return json({ success: true, mensaje: `Se importaron ${contador} movimientos`, contador, desde: fechas[0], hasta: fechas[contador - 1] });
  } catch (e) { const base = mensajeBase(e);
    return err("No se importó ningún movimiento. " + (base ?? (e instanceof Error && !e.message.startsWith("Failed query") ? e.message : "Revise el archivo")), 422, "error"); }
});
