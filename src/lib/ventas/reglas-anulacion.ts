/**
 * Reglas sin base de datos de las anulaciones y devoluciones (las prueba scripts/ventas/probar-anulaciones.mjs).
 * Sin importaciones: así la prueba las ejecuta directamente con Node.
 */

/** Lo que pasó con un producto de una venta en un lote. `anulado` = repuesto por anulación menos lo retirado al revertirla. */
export type LineaStock = { idProducto: number; idLote: number | null; vendido: number; devuelto: number; anulado: number };
/** cantidad > 0: vuelve al stock; cantidad < 0: sale del stock. */
export type AjusteStock = { idProducto: number; idLote: number | null; cantidad: number };

/**
 * Qué mover para que el stock coincida con el estado de la venta. Anulada: vuelve todo lo vendido que no se haya
 * devuelto ya, a sus mismos lotes. Vigente (anulación revertida): sale otra vez lo que la anulación repuso.
 * Repetirlo no mueve nada más.
 */
export function ajustesDeStock(lineas: LineaStock[], anulada: boolean): AjusteStock[] {
  const out: AjusteStock[] = [];
  for (const idProducto of [...new Set(lineas.map((l) => l.idProducto))].sort((a, b) => a - b)) {
    const ls = lineas.filter((l) => l.idProducto === idProducto);
    const suma = (f: (l: LineaStock) => number) => ls.reduce((s, l) => s + f(l), 0);
    const meta = anulada ? Math.max(0, suma((l) => l.vendido - l.devuelto)) : 0;
    let falta = Math.trunc(meta - suma((l) => l.anulado));
    if (!falta) continue;
    const signo = Math.sign(falta);
    falta = Math.abs(falta);
    for (const l of ls) {
      const metaLote = anulada ? Math.max(0, l.vendido - l.devuelto) : 0;
      const tomar = Math.min(falta, Math.trunc(signo * (metaLote - l.anulado)));
      if (tomar <= 0) continue;
      out.push({ idProducto, idLote: l.idLote, cantidad: signo * tomar });
      falta -= tomar;
    }
    if (falta > 0) out.push({ idProducto, idLote: null, cantidad: signo * falta });
  }
  return out;
}

export type NotaDinero = { tipo?: string | null; estado?: string | null; estadoSiat?: string | null; idFactura?: number | null; total: number };

/**
 * ¿Esta nota es dinero devuelto al cliente? Solo las de crédito, ligadas a una venta vigente y no anuladas.
 * Si la venta está anulada ya se descontó entera: contar además la nota sería descontar dos veces.
 */
export function esDevolucionDeDinero(nota: NotaDinero, estadoFactura: string | null | undefined): boolean {
  const M = (s?: string | null) => String(s ?? "").toUpperCase();
  return M(nota.tipo || "CREDITO") === "CREDITO" && !!nota.idFactura && nota.total > 0
    && !["ANULADA", "INACTIVO"].includes(M(nota.estado)) && M(nota.estadoSiat) !== "ANULADA" && M(estadoFactura) !== "ANULADA";
}

/** Cómo se devolvió el dinero. Sin dato (notas anteriores): efectivo. */
export const metodoDevolucion = (v: unknown): "EFECTIVO" | "QR" => (String(v ?? "").trim().toUpperCase() === "QR" ? "QR" : "EFECTIVO");

/** Qué hacer con el asiento de una nota, dado lo que debe sumar (0 = nada) y los asientos vigentes que ya tiene. */
export function cambioDeAsiento(monto: number, vigentes: number[]): { anular: boolean; crear: boolean } {
  const bien = monto > 0 ? vigentes.length === 1 && Math.abs(vigentes[0] - monto) < 0.005 : vigentes.length === 0;
  return bien ? { anular: false, crear: false } : { anular: vigentes.length > 0, crear: monto > 0 };
}
