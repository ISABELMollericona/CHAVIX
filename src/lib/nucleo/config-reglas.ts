import defaults from "./configuraciones-defaults.json";

export type CfgDefault = { clave: string; valor: string; tipo: string; grupo: string; descripcion: string };
export const DEFAULTS = defaults as CfgDefault[];
export const MASCARA_SECRETO = "••••••••";

export const esClaveMultisucursal = (c: string) => c.startsWith("multisucursal_") || c.startsWith("precios_sucursal_");
const esSiatLegada = (c: string) => ["SIAT_AMBIENTE", "SIAT_NIT", "SIAT_MODALIDAD", "siat_codigo_sistema", "siat_codigo_modalidad"].includes(c);
export const esClaveSiatCentral = (c: string) =>
  c === "siat_ambiente" || /^siat_(url_|diag_|cred_|hosts_autorizados_|ambiente_cambiado_en$|config_historial$)/.test(c) || esSiatLegada(c);
export const esClaveSecreta = (c: string) =>
  ["SIAT_TOKEN", "siat_modo_cufd", "siat_modo_cufd_control", "siat_modo_cuis"].includes(c) || /(token|api_?key|password|secret)/i.test(c);
