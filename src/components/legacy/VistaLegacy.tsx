import LegacyScripts from "./LegacyScripts";
import { renderPlantilla, type CtxPlantilla } from "@/lib/nucleo/plantilla";
import type { ScriptDef } from "./boot";

export type VistaGenerada = { head: string; content: string; scripts: { attrs: string; body: string }[] };

/** Renderiza una vista Blade convertida: HTML + CSS en servidor, scripts ejecutados en cliente en el orden original. */
export default function VistaLegacy({ id, vista, ctx, shell = true }: { id: string; vista: VistaGenerada; ctx: CtxPlantilla; shell?: boolean }) {
  const html = renderPlantilla(vista.head + vista.content, ctx);
  const flags = `window.CHX_FLAGS=${JSON.stringify(ctx.flags ?? {})};`;
  const scripts: ScriptDef[] = vista.scripts.map((s) => {
    const src = /\bsrc=["']([^"']+)["']/.exec(s.attrs)?.[1];
    return src ? { src } : { code: renderPlantilla(s.body, ctx) };
  });
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: flags }} />
      <div style={{ display: "contents" }} dangerouslySetInnerHTML={{ __html: html }} />
      <LegacyScripts id={id} scripts={scripts} shell={shell} />
    </>
  );
}
