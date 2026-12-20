import { eq } from "drizzle-orm";
import { db } from "@/db";
import { clientes } from "@/db/schema";
import { con } from "@/lib/ventas/api";
import { cuerpo } from "@/lib/ventas/comun";
import { auditar } from "@/lib/nucleo/auditar";
import { obtenerConfiguracionCompleta } from "@/lib/siat/credenciales";
import { verificarNit, } from "@/lib/siat/operaciones-soap";
import { textoMensajes } from "@/lib/siat/soap";

export const maxDuration = 60;
export const POST = con("ventas_facturacion|ventas_cotizacion|ventas_notacredito_debito|ventas_clientes", "ver", async (a, req) => {
  const nit = String((await cuerpo(req)).nit ?? "").trim();
  if (!/^\d+$/.test(nit)) return { success: false, valido: false, mensaje: "El documento no es un NIT válido para SIAT: debe contener solo números.", error_conexion: false };
  if (["99001", "99002", "99003"].includes(nit)) return { success: true, valido: true, mensaje: "Código especial reservado del SIN", especial: true };
  const [cli] = await db.select().from(clientes).where(eq(clientes.nitCi, nit)).limit(1);
  if (cli && cli.nitVerificado !== null) return { success: true, valido: !!cli.nitVerificado, mensaje: cli.nitVerificadoMensaje, desdeCache: true };
  let valido = false, mensaje = "", errorConexion = false, success = false;
  try {
    const cfg = await obtenerConfiguracionCompleta();
    if (!cfg) { errorConexion = true; mensaje = "Sin CUIS vigente para verificar el NIT."; }
    else {
      const r = await verificarNit({ nit: cfg.nit, cuis: cfg.cuis, codigoSucursal: cfg.codigoSucursal, nitParaVerificacion: nit });
      success = r?.transaccion === true || r?.transaccion === "true";
      const txt = textoMensajes(r);
      // Mensaje 986 = "NIT ACTIVO"; otros = inexistente/inactivo
      valido = success && !/inexistente|no existe|inactivo/i.test(txt);
      mensaje = txt || (valido ? "NIT ACTIVO" : "NIT inexistente");
    }
  } catch (e) { errorConexion = true; mensaje = e instanceof Error ? e.message : "Error de conexión con SIAT"; }
  if (cli && !errorConexion) {
    await db.update(clientes).set({ nitVerificado: valido, nitVerificadoFecha: new Date(), nitVerificadoMensaje: mensaje.slice(0, 255) }).where(eq(clientes.id, cli.id));
    await auditar({ req, idUsuario: a.usuario.id, modulo: "ventas_clientes", tabla: "clientes", registroId: cli.id, operacion: "VERIFICAR_NIT_SIAT", despues: { valido, mensaje } });
  }
  return { success, valido, mensaje, error_conexion: errorConexion };
});
