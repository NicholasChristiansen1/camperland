// Godkända AI-artiklar och schemaläggning. En godkänd artikel sparas som artiklar/<id>.json i Vercel Blob
// med en publiceringstid (publishAt). Sajten läser dem när den byggs (src/content.config.ts) och tar bara
// med artiklar vars tid har passerat. Cron-jobbet /api/publicera bygger om sajten när en tid passeras.
import { put, get, list, del } from '@vercel/blob';

const TZ = 'Europe/Stockholm';

// Publiceringstider per dag (svensk tid). 7 om dagen ≈ 50 i veckan (ägarens mål 2026-12-18).
// Ändras med PUBLISH_SLOTS i Vercel, t.ex. "07:00,09:00,11:00".
export const SLOTS = (process.env.PUBLISH_SLOTS ?? '07:00,09:00,11:00,13:00,15:00,17:00,19:00').split(',').map((s) => s.trim()).filter(Boolean);

// Första publiceringsdag. Före lanseringen schemaläggs allt från och med detta datum. Ändras med LAUNCH_AT.
export const LAUNCH_AT = new Date(process.env.LAUNCH_AT ?? '2026-12-28T07:00:00+01:00');

const pathFor = (id) => `artiklar/${id}.json`;

export async function saveArticle(a) {
  await put(pathFor(a.id), JSON.stringify(a, null, 2), { access: 'private', contentType: 'application/json', addRandomSuffix: false, allowOverwrite: true });
}

export async function loadArticle(id) {
  const r = await get(pathFor(id), { access: 'private', useCache: false }).catch(() => null);
  if (!r || r.statusCode !== 200) return null;
  return JSON.parse(await new Response(r.stream).text());
}

export async function deleteArticle(id) {
  await del(pathFor(id)).catch(() => {});
}

export async function listArticles() {
  const out = [];
  let cursor;
  do {
    const page = await list({ prefix: 'artiklar/', cursor, limit: 1000 });
    for (const b of page.blobs) {
      const id = b.pathname.slice('artiklar/'.length, -'.json'.length);
      const a = await loadArticle(id).catch(() => null);
      if (a) out.push(a);
    }
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  return out.sort((x, y) => new Date(x.publishAt) - new Date(y.publishAt));
}

// Tidszonsoffset för Stockholm ett visst datum (+01:00 eller +02:00).
function offsetFor(day) {
  const d = new Date(`${day}T12:00:00Z`);
  const local = new Date(d.toLocaleString('en-US', { timeZone: TZ }));
  const utc = new Date(d.toLocaleString('en-US', { timeZone: 'UTC' }));
  const h = Math.round((local - utc) / 3600e3);
  return `+0${h}:00`;
}
const dayOf = (d) => new Intl.DateTimeFormat('sv-SE', { timeZone: TZ }).format(d);

// Nästa lediga publiceringstid efter max(nu, lansering).
export function nextSlot(taken, now = new Date()) {
  const busy = new Set(taken.map((t) => new Date(t).getTime()));
  const start = new Date(Math.max(now.getTime() + 10 * 60e3, LAUNCH_AT.getTime() - 60e3));
  let day = dayOf(start);
  for (let i = 0; i < 400; i++) {
    for (const s of SLOTS) {
      const t = new Date(`${day}T${s}:00${offsetFor(day)}`);
      if (t >= start && !busy.has(t.getTime())) return t;
    }
    const d = new Date(`${day}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + 1); day = d.toISOString().slice(0, 10);
  }
  throw new Error('hittade ingen ledig tid');
}

export const fmtSv = (d) => new Date(d).toLocaleString('sv-SE', { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

const SECTION_SLUG = { lagar: 'lagar-och-regler' };
export const articleUrl = (site, a) => `${site}/${SECTION_SLUG[a.section] ?? a.section}/${a.slug}`;

// Startar en ny produktionsbyggning av sajten (samma källkod som nu) så att nya artiklar kommer med.
// Kräver VERCEL_TOKEN (skapas av ägaren i Vercel) i miljövariablerna.
export async function rebuildSite() {
  const token = process.env.VERCEL_TOKEN;
  if (!token) throw new Error('VERCEL_TOKEN saknas');
  const team = process.env.VERCEL_TEAM_ID ?? 'team_j2iycyLjiOTSQpq4jDJaPssp';
  const project = process.env.VERCEL_PROJECT_ID_SITE ?? 'prj_dz2a2GKT7csvY3ZlKhqBWdbj49Bv';
  const H = { authorization: `Bearer ${token}`, 'content-type': 'application/json' };
  const r = await fetch(`https://api.vercel.com/v6/deployments?projectId=${project}&teamId=${team}&target=production&state=READY&limit=1`, { headers: H });
  if (!r.ok) throw new Error(`Vercel ${r.status}: ${await r.text()}`);
  const latest = (await r.json()).deployments?.[0];
  if (!latest) throw new Error('ingen produktionsversion hittades');
  const d = await fetch(`https://api.vercel.com/v13/deployments?teamId=${team}&forceNew=1`, {
    method: 'POST', headers: H,
    body: JSON.stringify({ name: latest.name, deploymentId: latest.uid, target: 'production', meta: { action: 'schemalagd-publicering' } }),
  });
  if (!d.ok) throw new Error(`Vercel ${d.status}: ${await d.text()}`);
  return (await d.json()).id;
}
