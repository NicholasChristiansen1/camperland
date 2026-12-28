export type Part = { kind: 'html'; html: string } | { kind: 'verktyg' } | { kind: 'tips' };

// Delar artikelns HTML vid <!--verktyg--> och lägger ett lästips före mellanrubriken närmast mitten.
// Korta texter (färre än fyra mellanrubriker) får inget lästips.
export function splitBody(html: string): Part[] {
  if (!html) return [];
  const heads = [...html.matchAll(/<h2[ >]/g)].map((m) => m.index);
  const tool = html.search(/<!--\s*verktyg\s*-->/);
  let cut = -1;
  if (heads.length >= 4) {
    const mitt = html.length / 2;
    // Inte precis intill räknaren, då konkurrerar de om uppmärksamheten.
    const val = heads.slice(1).filter((i) => tool < 0 || Math.abs(i - tool) > 400);
    if (val.length) cut = val.reduce((a, b) => (Math.abs(b - mitt) < Math.abs(a - mitt) ? b : a));
  }
  const punkter = [{ i: cut, kind: 'tips' as const }, { i: tool, kind: 'verktyg' as const }].filter((p) => p.i >= 0).sort((a, b) => a.i - b.i);
  const parts: Part[] = [];
  let pos = 0;
  for (const p of punkter) {
    parts.push({ kind: 'html', html: html.slice(pos, p.i) }, { kind: p.kind });
    pos = p.i;
  }
  parts.push({ kind: 'html', html: html.slice(pos) });
  return parts;
}
