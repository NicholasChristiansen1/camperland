// Körs före varje bygge. Ägarens bildregler (2026-12-19):
// - varje artikel minst 1 bild (image + imageAlt + imageCredit), och bildfilen ska finnas om den ligger lokalt
// - reportage minst 4 bilder: huvudbild + minst 3 bilder i brödtexten
// - produktnyhet (undervinjett "Nya modeller") gärna 2 bilder: bara en varning
import { readdirSync, readFileSync, existsSync } from 'node:fs';
const root = 'src/content/articles';
const fel = [], varn = [];
for (const lang of readdirSync(root)) {
  for (const f of readdirSync(`${root}/${lang}`).filter((x) => x.endsWith('.md'))) {
    const md = readFileSync(`${root}/${lang}/${f}`, 'utf8');
    const fm = md.match(/^---\n([\s\S]*?)\n---/)?.[1] ?? '';
    const body = md.slice(fm.length + 8);
    const get = (k) => fm.match(new RegExp(`^${k}:\\s*"?(.*?)"?\\s*$`, 'm'))?.[1] ?? '';
    if (/^draft:\s*true/m.test(fm)) continue;
    const id = `${lang}/${f}`;
    const image = get('image');
    if (!image) { fel.push(`${id}: saknar bild (image)`); continue; }
    if (!get('imageCredit')) fel.push(`${id}: saknar fotograf (imageCredit, "Namn / Unsplash")`);
    if (!get('imageAlt')) fel.push(`${id}: saknar bildbeskrivning (imageAlt)`);
    if (image.startsWith('/') && !image.startsWith('/api/') && !existsSync(`public${image}`)) fel.push(`${id}: bildfilen public${image} finns inte`);
    const inBody = (body.match(/!\[[^\]]*\]\([^)]+\)/g) ?? []).length;
    if (get('section') === 'reportage' && inBody < 3) fel.push(`${id}: reportage kräver minst 4 bilder (huvudbild + 3 i brödtexten), har ${1 + inBody}`);
    if (/nya modeller/i.test(get('sub')) && inBody < 1) varn.push(`${id}: produktnyhet, gärna en produktbild till`);
  }
}
for (const v of varn) console.warn('Bildvarning:', v);
if (fel.length) { console.error('Bildregler bryts:\n- ' + fel.join('\n- ')); process.exit(1); }
console.log('Bildregler ok');
