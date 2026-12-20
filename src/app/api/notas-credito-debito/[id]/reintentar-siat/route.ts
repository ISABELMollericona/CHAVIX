import { con } from "@/lib/ventas/api";

export const maxDuration = 60;

import { emitirNota } from "@/lib/siat/notas";
export const POST = con<{ id: string }>("ventas_notacredito_debito", "editar", async (a, req, p) => Response.json(await emitirNota(Number(p.id), { idUsuario: a.usuario.id, usuarioNombre: a.usuario.nombre, req })));
