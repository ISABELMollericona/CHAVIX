/** Sangría del XML fiscal para verlo o descargarlo (equivale a DOMDocument::formatOutput). No altera el XML guardado. */
export function formatearXml(xml: string): string {
  const partes = xml.trim().replace(/>\s+</g, "><").match(/<!\[CDATA\[[\s\S]*?\]\]>|<!--[\s\S]*?-->|<[^>]+>|[^<]+/g);
  if (!partes) return xml;
  const lineas: string[] = [];
  let nivel = 0;
  const poner = (t: string) => lineas.push("  ".repeat(nivel) + t);
  for (let i = 0; i < partes.length; i++) {
    const p = partes[i];
    if (p.startsWith("</")) { nivel = Math.max(0, nivel - 1); poner(p); }
    else if (p.startsWith("<?") || p.startsWith("<!") || p.endsWith("/>") || !p.startsWith("<")) poner(p);
    else if (partes[i + 1]?.startsWith("</")) { poner(p + partes[++i]); }
    else if (partes[i + 2]?.startsWith("</") && !partes[i + 1].startsWith("<")) { poner(p + partes[i + 1] + partes[i + 2]); i += 2; }
    else { poner(p); nivel++; }
  }
  return lineas.join("\n") + "\n";
}
