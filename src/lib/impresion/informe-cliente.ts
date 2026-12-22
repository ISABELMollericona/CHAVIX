// Armado en el navegador de un informe en hoja carta (mismo formato que la factura en carta; sin QR ni firmas).
import { datosHtml, informeCartaHtml, tablaHtml, totalesHtml, notaHtml, fechaBo, type Align, type Celda, type EmpresaCarta, type FilaDato } from "./informe-carta";

const NUM = /^\s*(Bs\.?\s*)?-?\d[\d.,]*\s*%?\s*$/;
let cacheEmpresa: Promise<EmpresaCarta> | null = null;
/** Datos del negocio (logo, NIT…) desde /api/impresion/empresa; se piden una sola vez por pantalla. */
export function empresaImpresion(): Promise<EmpresaCarta> {
  cacheEmpresa ??= fetch("/api/impresion/empresa").then((r) => { if (!r.ok) throw new Error("empresa"); return r.json(); }).catch((e) => { cacheEmpresa = null; throw e; });
  return cacheEmpresa;
}

export type InformeCliente = {
  titulo: string; subtitulo?: string;
  /** Bloque derecho de la cabecera (N°, fecha…). */
  identificacion?: FilaDato[];
  /** Datos en dos columnas bajo el título. */
  datos?: FilaDato[];
  cabeceras: string[]; filas: Celda[][];
  /** Anchos en % (si falta, se reparten por igual) y alineaciones (si falta, números a la derecha). */
  anchos?: number[]; aligns?: (Align | undefined)[];
  totales?: [string, string, { grande?: boolean }?][];
  nota?: string; notaEtiqueta?: string;
  horizontal?: boolean; vacio?: string;
};

export function htmlInformeCliente(emp: EmpresaCarta, o: InformeCliente): string {
  const n = o.cabeceras.length;
  const columnas = o.cabeceras.map((titulo, i) => ({
    titulo, ancho: o.anchos?.[i] ?? 100 / n,
    align: (o.aligns ? o.aligns[i] : o.filas.length && o.filas.every((f) => f[i] == null || f[i] === "" || f[i] === "-" || typeof f[i] === "number" || NUM.test(String(f[i]))) ? "r" : undefined) as Align | undefined,
  }));
  const mitad = Math.ceil((o.datos?.length ?? 0) / 2);
  return informeCartaHtml({
    emp, titulo: o.titulo, subtitulo: o.subtitulo, horizontal: o.horizontal,
    identificacion: o.identificacion ?? [["FECHA:", fechaBo(new Date(), { segundos: false })]],
    cuerpo: [
      ...(o.datos?.length ? [datosHtml({ izq: o.datos.slice(0, mitad), der: o.datos.slice(mitad), compacto: true })] : []),
      tablaHtml({ columnas, filas: o.filas, vacio: o.vacio }),
      ...(o.totales?.length ? [totalesHtml(o.totales as [string, string, { grande?: boolean }][])] : []),
      ...(o.nota ? [notaHtml(o.nota, o.notaEtiqueta)] : []),
    ],
  });
}

/** Abre la ventana (en el clic, para que no la bloqueen) y escribe el informe cuando llegan los datos del negocio. */
export async function abrirInformeCliente(o: InformeCliente, aviso: (m: string) => void = alert, abrir?: () => Window | null) {
  const w = abrir ? abrir() : window.open("", "_blank");
  if (!w) return aviso("Permite ventanas emergentes para imprimir.");
  try {
    const html = htmlInformeCliente(await empresaImpresion(), o);
    w.document.open(); w.document.write(html); w.document.close(); w.focus();
  } catch { w.close(); aviso("No se pudo preparar la impresión."); }
}
