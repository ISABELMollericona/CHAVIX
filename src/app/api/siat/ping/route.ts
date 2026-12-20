import { con } from "@/lib/ventas/api";

export const maxDuration = 60;

import { verificarComunicacion } from "@/lib/siat/operaciones-soap";
export const GET = con("impuestos|configuraciones", "ver", async () => verificarComunicacion());
