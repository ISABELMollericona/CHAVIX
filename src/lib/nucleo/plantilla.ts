// Evaluador de las plantillas generadas desde Blade (<!--IF:expr--> ... <!--ELSE--> ... <!--ENDIF-->).
// Las expresiones salen de nuestros propios archivos de origen (scripts/nucleo/convert-*.mjs), nunca de datos del usuario.

export type CtxPlantilla = {
  P: (slug: string, accion: string) => boolean;
  MULTI: boolean;
  SUC: (accion: string) => boolean;
  flags?: Record<string, unknown>;
  pathname?: string;
  reemplazos?: Record<string, string>;
};

const TOKEN = /<!--(IF|ELIF|ELSE|ENDIF|PHP)(?::([\s\S]*?))?-->/g;

const escapar = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

function evaluar(expr: string, ctx: CtxPlantilla, V: Record<string, number>): boolean {
  const nombres = ["P", "MULTI", "SUC", "V", ...Object.keys(ctx.flags ?? {})];
  const valores = [ctx.P, ctx.MULTI, ctx.SUC, V, ...Object.values(ctx.flags ?? {})];
  try {
    return !!new Function(...nombres, `return (${expr});`)(...valores);
  } catch {
    return false;
  }
}

function coincide(path: string, patron: string) {
  const p = path.replace(/^\/+/, "");
  if (patron.endsWith("*")) return p.startsWith(patron.slice(0, -1));
  return p === patron;
}

export function renderPlantilla(html: string, ctx: CtxPlantilla): string {
  const V: Record<string, number> = {};
  let salida = "";
  let ultimo = 0;
  // pila: cada nivel { padreActivo, tomado (alguna rama ya fue verdadera), activo }
  const pila: { padre: boolean; tomado: boolean; activo: boolean }[] = [];
  const activo = () => (pila.length ? pila[pila.length - 1].activo : true);
  let m: RegExpExecArray | null;
  TOKEN.lastIndex = 0;
  while ((m = TOKEN.exec(html))) {
    if (activo()) salida += html.slice(ultimo, m.index);
    ultimo = m.index + m[0].length;
    const [, tipo, arg] = m;
    if (tipo === "PHP") {
      if (activo()) new Function("P", "MULTI", "SUC", "V", arg)(ctx.P, ctx.MULTI, ctx.SUC, V);
    } else if (tipo === "IF") {
      const padre = activo();
      const v = padre && evaluar(arg, ctx, V);
      pila.push({ padre, tomado: v, activo: v });
    } else if (tipo === "ELIF") {
      const n = pila[pila.length - 1];
      const v = n.padre && !n.tomado && evaluar(arg, ctx, V);
      n.activo = v; n.tomado = n.tomado || v;
    } else if (tipo === "ELSE") {
      const n = pila[pila.length - 1];
      n.activo = n.padre && !n.tomado; n.tomado = true;
    } else pila.pop();
  }
  if (activo()) salida += html.slice(ultimo);

  salida = salida.replace(/\{\{ACT:(\w+):([^}]*)\}\}/g, (_, cls, pats: string) =>
    ctx.pathname && pats.split(",").some((p) => coincide(ctx.pathname!, p)) ? cls : "");
  for (const [k, v] of Object.entries(ctx.reemplazos ?? {})) salida = salida.split(k).join(escapar(v));
  return salida;
}
