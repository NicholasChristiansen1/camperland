// Hämtar ett gratis Unsplash-foto (Unsplash-licensen) i 1600x900 och sätter bildfälten i en artikel.
// node scripts/unsplash-bild.mjs <slug> <photo-id> "<Fotograf>" "<alt-text>" [lang=sv]
import { writeFileSync, readFileSync, mkdirSync } from 'node:fs';
const [slug, id, by, alt, lang = 'sv'] = process.argv.slice(2);
if (!slug || !id || !by || !alt) { console.error('usage: <slug> <photo-id> <fotograf> <alt> [lang]'); process.exit(1); }
const url = `https://images.unsplash.com/photo-${id}?w=1600&h=900&fit=crop&crop=entropy&q=80&fm=jpg`;
const r = await fetch(url);
if (!r.ok) throw new Error(`HTTP ${r.status} ${url}`);
mkdirSync('public/bilder', { recursive: true });
writeFileSync(`public/bilder/${slug}.jpg`, Buffer.from(await r.arrayBuffer()));
const f = `src/content/articles/${lang}/${slug}.md`;
let md = readFileSync(f, 'utf8');
const [, fm, body] = md.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
const lines = fm.split('\n').filter((l) => !/^image(Alt|Credit)?:/.test(l));
lines.push(`image: "/bilder/${slug}.jpg"`, `imageAlt: ${JSON.stringify(alt)}`, `imageCredit: ${JSON.stringify(by + ' / Unsplash')}`);
writeFileSync(f, `---\n${lines.join('\n')}\n---\n${body}`);
console.log('ok', slug);
