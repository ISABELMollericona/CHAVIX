import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { auditoriaSistema, usuarios } from "@/db/schema";
import { autorizar } from "@/lib/auth/guard";
import { condiciones } from "@/lib/nucleo/auditoria";
import { datosEmpresaImpresion } from "@/lib/siat/empresa-impresion";
import { datosHtml, fechaBo, informeCartaHtml, tablaHtml } from "@/lib/impresion/informe-carta";

/** Informe de auditoría en hoja carta horizontal (mismos datos que el CSV; respeta los filtros). */
export async function GET(req: Request) {
  const a = await autorizar("administracion_auditoria", "descargar");
  if ("res" in a) return a.res;
  const sp = new URL(req.url).searchParams;
  const filtro = { id_usuario: sp.get("id_usuario"), modulo: sp.get("modulo"), accion: sp.get("accion"), tabla: sp.get("tabla"), fecha_desde: sp.get("fecha_desde"), fecha_hasta: sp.get("fecha_hasta") };
  const filas = await db.select({ id: auditoriaSistema.id, u: usuarios.nombre, modulo: auditoriaSistema.modulo, tabla: auditoriaSistema.tabla, accion: auditoriaSistema.accion, ip: auditoriaSistema.ipAddress, f: auditoriaSistema.fechaAccion })
    .from(auditoriaSistema).leftJoin(usuarios, eq(usuarios.id, auditoriaSistema.idUsuario)).where(condiciones(filtro)).orderBy(desc(auditoriaSistema.fechaAccion)).limit(5000);
  const emp = await datosEmpresaImpresion();
  const dia = (s: string | null) => (s ? s.split("-").reverse().join("/") : "");
  const periodo = filtro.fecha_desde || filtro.fecha_hasta ? `${dia(filtro.fecha_desde) || "…"} al ${dia(filtro.fecha_hasta) || "…"}` : "Todos";
  const html = informeCartaHtml({
    emp, titulo: "INFORME DE AUDITORÍA", tituloVentana: "Informe de auditoría", horizontal: true, mostrarNit: true,
    cuerpo: [
      datosHtml({ izq: [["PERIODO:", periodo], ["MÓDULO:", filtro.modulo || "Todos"]], der: [["ACCIÓN:", filtro.accion || "Todas"], ["REGISTROS:", String(filas.length)]], compacto: true }),
      tablaHtml({
        columnas: [{ titulo: "ID", ancho: 7, align: "c" }, { titulo: "Usuario", ancho: 20 }, { titulo: "Módulo", ancho: 17 }, { titulo: "Tabla", ancho: 17 }, { titulo: "Acción", ancho: 11, align: "c" }, { titulo: "IP", ancho: 12 }, { titulo: "Fecha", ancho: 16 }],
        filas: filas.map((r) => [r.id, r.u ?? "N/A", r.modulo, r.tabla, r.accion, r.ip, fechaBo(r.f, { segundos: true })]), vacio: "Sin registros de auditoría",
      }),
    ],
  });
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8" } });
}
