/**
 * Configuración SIAT. Los secretos (token API, NIT, código de sistema) SOLO por variables de entorno:
 *   SIN_API_KEY (o SIAT_TOKEN), SIN_NIT, SIN_CODIGO_SISTEMA, SIN_AMBIENTE (1 prod / 2 piloto), SIN_MODALIDAD.
 * Las URLs se pueden sobreescribir con SIN_URL_<SERVICIO>; por defecto se derivan del ambiente.
 */
export class SiatConfigError extends Error {}

export const SERVICIOS = {
  codigos: { path: "FacturacionCodigos", env: "SIN_URL_CODIGOS" },
  sincronizacion: { path: "FacturacionSincronizacion", env: "SIN_URL_SINCRONIZACION" },
  operaciones: { path: "FacturacionOperaciones", env: "SIN_URL_OPERACIONES" },
  compra_venta: { path: "ServicioFacturacionCompraVenta", env: "SIN_URL_COMPRA_VENTA" },
  ajuste: { path: "ServicioFacturacionDocumentoAjuste", env: "SIN_URL_AJUSTE" },
  recepcion_compras: { path: "ServicioRecepcionCompras", env: "SIN_URL_RECEPCION_COMPRAS" },
} as const;
export type Servicio = keyof typeof SERVICIOS;

const BASE_PILOTO = "https://pilotosiatservicios.impuestos.gob.bo/v2";
const BASE_PRODUCCION = "https://siatrest.impuestos.gob.bo/v2";
export const NAMESPACE = "https://siat.impuestos.gob.bo/";

const env = (k: string) => (process.env[k] ?? "").trim();

export type CredAmbiente = { token: string; codigoSistema: string; nit: string; modalidad: number };
let bd: { activo?: 1 | 2; porAmb: Partial<Record<number, CredAmbiente>> } = { porAmb: {} };
/** Lo llena cargarCredenciales() (./credenciales-bd). Lo guardado en Configuración manda sobre el entorno. */
export const setCredencialesBD = (v: typeof bd) => { bd = v; };

export function ambienteActivo(): 1 | 2 {
  if (bd.activo) return bd.activo;
  const v = env("SIN_AMBIENTE");
  if (v !== "1" && v !== "2") throw new SiatConfigError("Ambiente SIAT no definido: configúrelo en Configuraciones → Servicios SIAT. No se asume piloto.");
  return Number(v) as 1 | 2;
}
export const ambienteOrNull = () => { try { return ambienteActivo(); } catch { return null; } };
const guardada = () => bd.porAmb[ambienteOrNull() ?? 0];
export const modalidad = () => guardada()?.modalidad || Number(env("SIN_MODALIDAD") || 2);
export const token = () => guardada()?.token || env("SIN_API_KEY") || env("SIAT_TOKEN");
export const nitEnv = () => guardada()?.nit || env("SIN_NIT") || env("SIAT_NIT");
export const codigoSistema = () => guardada()?.codigoSistema || env("SIN_CODIGO_SISTEMA") || env("SIAT_CODIGO_SISTEMA");

/** URL de un servicio en un ambiente dado (para mostrarla en Configuraciones). */
export const urlDe = (s: Servicio, amb: 1 | 2) => env(SERVICIOS[s].env).replace(/\?wsdl$/i, "") || `${amb === 1 ? BASE_PRODUCCION : BASE_PILOTO}/${SERVICIOS[s].path}`;
export function endpoint(s: Servicio): string {
  const def = SERVICIOS[s];
  const o = env(def.env).replace(/\?wsdl$/i, "");
  if (o) return o;
  return `${ambienteActivo() === 1 ? BASE_PRODUCCION : BASE_PILOTO}/${def.path}`;
}
export const urlQr = () =>
  env("SIN_URL_QR") || (ambienteOrNull() === 1 ? "https://siat.impuestos.gob.bo/consulta/QR" : "https://pilotosiat.impuestos.gob.bo/consulta/QR");

/** Parámetros fijos (equivalentes a config/siat.php). */
export const siatParams = {
  tipoEmision: () => Number(env("SIAT_TIPO_EMISION") || 1),
  tipoFactura: () => Number(env("SIAT_TIPO_FACTURA") || 1),
  codigoEmision: () => Number(env("SIAT_CODIGO_EMISION") || 1),
  codigoEmisionPaquete: () => Number(env("SIAT_CODIGO_EMISION_PAQUETE") || 2),
  codigoEmisionMasiva: () => Number(env("SIAT_CODIGO_EMISION_MASIVA") || 3),
  actividadEconomica: () => env("SIAT_ACTIVIDAD_ECONOMICA") || "4772100",
  codigoProductoSin: () => Number(env("SIAT_CODIGO_PRODUCTO_SIN") || 1003655),
  unidadMedida: () => Number(env("SIAT_UNIDAD_MEDIDA") || 58),
  leyenda: () => env("SIAT_LEYENDA") || "Ley N 453: El proveedor debe brindar atencion sin discriminacion",
  hashSobreGzip: () => (env("SIAT_HASH_SOBRE_GZIP") || "true") !== "false",
  omitirEvento: () => env("SIAT_OMITIR_EVENTO") === "true",
  cafc: (sector: number) => (sector === 1 ? env("SIAT_CAFC_VALOR_SECTOR1") : sector === 35 ? env("SIAT_CAFC_VALOR_SECTOR35") : "") || env("SIAT_CAFC_VALOR"),
  timeoutMs: () => Number(env("SIN_SOAP_TIMEOUT_MS") || 30000),
  timeoutLargoMs: () => Number(env("SIN_SOAP_TIMEOUT_LARGO_MS") || 120000),
};

/** Para Vercel: las rutas SIAT que llaman al SIN declaran este maxDuration (segundos). */
export const MAX_DURATION_SIAT = 60;
export const MAX_DURATION_SIAT_LARGO = 300;
