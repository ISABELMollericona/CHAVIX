import { con } from "@/lib/ventas/api";
import { TIPOS_DOCUMENTO, opcionesTipoDocumento } from "@/lib/ventas/comun";
export const GET = con("ventas_clientes|ventas_facturacion|ventas_cotizacion|ventas_notacredito_debito", "ver", async () => ({ success: true, tipos: Object.fromEntries(Object.entries(TIPOS_DOCUMENTO).map(([k, v]) => [k, { ...v, pattern: v.pattern.source, activo: true }])), opciones: opcionesTipoDocumento() }));
