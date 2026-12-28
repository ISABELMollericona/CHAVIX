"use client";
// Botones «Exportar Excel» y «Exportar PDF» de los listados (la lógica está en public/js/chavix-exportar.js).
import type { CSSProperties } from "react";

export type Informe = {
  titulo: string; nombre?: string; cabeceras?: string[]; filas?: unknown[][];
  resumen?: Record<string, string | number>; secciones?: { titulo: string; cabeceras: string[]; filas: unknown[][] }[];
};

export async function exportarInforme(formato: "excel" | "pdf", datos: () => Informe | Promise<Informe>) {
  const x = (window as any).chavixExportar; // eslint-disable-line @typescript-eslint/no-explicit-any
  if (!x) return alert("La exportación todavía se está cargando, intente de nuevo.");
  try { x[formato](await datos()); } catch (e) { alert("No se pudo exportar: " + (e as Error).message); }
}

const estilo = (fondo: string): CSSProperties => ({ background: fondo, color: "#fff", border: "none", padding: "6px 14px", borderRadius: 5, cursor: "pointer", fontWeight: 600, fontSize: "0.85rem" });

export default function BotonesExportar({ datos, soloExcel, soloPdf }: { datos: () => Informe | Promise<Informe>; soloExcel?: boolean; soloPdf?: boolean }) {
  return (
    <div className="chx-exportar" style={{ display: "flex", gap: 8, justifyContent: "flex-end", flexWrap: "wrap", padding: "6px 0", flexShrink: 0 }}>
      {!soloPdf && <button type="button" style={estilo("#2e7d32")} onClick={() => void exportarInforme("excel", datos)}><i className="fas fa-file-excel" aria-hidden="true" /> Exportar Excel</button>}
      {!soloExcel && <button type="button" style={estilo("#6c757d")} onClick={() => void exportarInforme("pdf", datos)}><i className="fas fa-file-pdf" aria-hidden="true" /> Exportar PDF</button>}
    </div>
  );
}
