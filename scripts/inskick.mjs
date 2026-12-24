#!/usr/bin/env node
// Redaktionsverktyg för Claude: hanterar inskick från camperland.se/skicka-in.
//   node scripts/inskick.mjs list
//   node scripts/inskick.mjs show <id>
//   node scripts/inskick.mjs publish <id>        skriver artikeln + bild till repot (sedan: bygg, commit, push, deploy)
//   node scripts/inskick.mjs notify <id> <url>   markerar som publicerad och mejlar avsändaren
//   node scripts/inskick.mjs reject <id>
//   node scripts/inskick.mjs bevaka [dagar] [max]  kör bevakningen av förstahandskällor nu
//   node scripts/inskick.mjs tips <url> [källa]   granska en nyhet från en förstahandskälla
//   node scripts/inskick.mjs ko                   godkända artiklar och deras publiceringstider
//   node scripts/inskick.mjs agenter              skapar eller uppdaterar Jörgen och Åke (efter ändring i api/_lib/agenter.js)
//   node scripts/inskick.mjs agenttest <id> [modell]  provkör dem på ett inskick utan att ändra eller mejla något
// Kräver ADMIN_TOKEN (hämtas med: vercel env pull .env.local --environment production).
import fs from 'node:fs';
import path from 'node:path';

const SITE = process.env.SITE_URL ?? 'https://camperland.se';
const envFile = ['.admin-token.local', '.env.local'].find((f) => fs.existsSync(f));
const env = envFile ? Object.fromEntries(fs.readFileSync(envFile, 'utf8').split('\n').filter((l) => l.includes('=')).map((l) => { const i = l.indexOf('='); return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^"|"$/g, '')]; })) : {};
const TOKEN = process.env.ADMIN_TOKEN ?? env.ADMIN_TOKEN;
if (!TOKEN) { console.error('ADMIN_TOKEN saknas. Kör: vercel env pull .env.local --environment production'); process.exit(1); }
const H = { authorization: `Bearer ${TOKEN}` };

const api = async (qs) => { const r = await fetch(`${SITE}/api/admin?${qs}`, { headers: H }); if (!r.ok) throw new Error(`${r.status} ${await r.text()}`); return r; };
const post = async (body) => { const r = await fetch(`${SITE}/api/admin`, { method: 'POST', headers: { ...H, 'content-type': 'application/json' }, body: JSON.stringify(body) }); if (!r.ok) throw new Error(`${r.status} ${await r.text()}`); return r.json(); };
const q = (s) => JSON.stringify(s);

const SECTION_SLUG = { lagar: 'lagar-och-regler' };

const [cmd, id, arg] = process.argv.slice(2);

if (cmd === 'list') {
  const { items } = await (await api('action=list')).json();
  for (const i of items) console.log(`${i.id.slice(0, 8)}  ${i.status.padEnd(10)} ${i.score ?? '-'}/${i.scoreMax ?? '-'}  ${i.usd != null ? '$' + i.usd.toFixed(3) : '      '}  ${i.createdAt.slice(0, 16)}  ${i.from}: ${i.title ?? i.headline}`);
} else if (cmd === 'show') {
  console.log(JSON.stringify(await (await api(`action=get&id=${id}`)).json(), null, 2));
} else if (cmd === 'publish') {
  const s = await (await api(`action=get&id=${id}`)).json();
  const u = s.ai?.utkast;
  if (!u) throw new Error('Inskicket saknar AI-utkast');
  const now = new Date();
  const year = now.getFullYear();
  const main = s.images.find((i) => i.width > i.height) ?? s.images[0];
  let image;
  if (main) {
    const ext = path.extname(main.pathname).toLowerCase() || '.jpg';
    const rel = `/bilder/${year}/${u.slug}${ext}`;
    fs.mkdirSync(`public/bilder/${year}`, { recursive: true });
    const r = await api(`action=file&path=${encodeURIComponent(main.pathname)}`);
    fs.writeFileSync(`public${rel}`, Buffer.from(await r.arrayBuffer()));
    image = { src: rel, credit: main.credit };
  }
  const file = `src/content/articles/sv/${u.slug}.md`;
  if (fs.existsSync(file)) throw new Error(`${file} finns redan`);
  const fm = [
    '---',
    `title: ${q(u.title)}`,
    `lead: ${q(u.lead)}`,
    `date: ${q(now.toISOString())}`,
    `section: ${q(u.section)}`,
    u.sub && `sub: ${q(u.sub)}`,
    image && `image: ${q(image.src)}`,
    image && `imageAlt: ${q(u.image_caption)}`,
    image && `imageCredit: ${q(image.credit)}`,
    `source: ${q(s.type === 'press' ? `Pressmeddelande från ${s.company || s.name}` : 'Läsartips')}`,
    s.type === 'press' && s.link && `sourceUrl: ${q(s.link)}`,
    `translationKey: ${q(u.slug)}`,
    `inskick: ${q(s.id)}`,
    '---', '', u.body.trim(), '',
  ].filter(Boolean).join('\n');
  fs.writeFileSync(file, fm);
  const sectionSlug = SECTION_SLUG[u.section] ?? u.section;
  console.log(JSON.stringify({ file, image: image?.src ?? null, url: `${SITE}/${sectionSlug}/${u.slug}`, title: u.title }, null, 2));
} else if (cmd === 'notify') {
  const s = await (await api(`action=get&id=${id}`)).json();
  console.log(await post({ action: 'published', id: s.id, url: arg, title: process.argv[5] }));
} else if (cmd === 'bevaka') {
  // Startar bevakningen direkt: node scripts/inskick.mjs bevaka [dagar bakåt] [max antal]
  console.log(await post({ action: 'bevaka', dagar: Number(id) || 2, max: Number(arg) || undefined }));
} else if (cmd === 'tips') {
  // Egen nyhet från en förstahandskälla: node scripts/inskick.mjs tips <url> [källans namn]
  console.log(await post({ action: 'redaktion', url: id, kalla: arg }));
} else if (cmd === 'kostnad') {
  console.log(await (await api('action=kostnad')).json());
} else if (cmd === 'ko') {
  const { items } = await (await api('action=ko')).json();
  for (const i of items) console.log(`${i.id}  ${i.when.padEnd(18)} ${i.live ? 'publicerad' : 'väntar   '}  ${i.title}`);
} else if (cmd === 'agenter') {
  console.log(await post({ action: 'agenter' }));
} else if (cmd === 'agenttest') {
  console.log(JSON.stringify(await post({ action: 'agenttest', id, model: arg }), null, 2));
} else if (cmd === 'reject') {
  console.log(await post({ action: 'reject', id }));
} else {
  console.log('Användning: list | show <id> | publish <id> | notify <id> <url> [titel] | reject <id> | bevaka [dagar] [max] | tips <url> [källa] | ko | agenter | agenttest <id> [modell]');
}
