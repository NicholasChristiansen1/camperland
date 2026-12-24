// Redaktionens API. Används av Claude via scripts/inskick.mjs. Kräver ADMIN_TOKEN.
import { get, put } from '@vercel/blob';
import { waitUntil } from '@vercel/functions';
import { json, esc, safeEqual, loadSubmission, saveSubmission, listSubmissionIds, sendMail, keepForever, randomToken, SITE } from './_lib/common.js';
import { extractSource, loadSeen, saveSeen, normUrl } from './_lib/bevakning.js';
import { processSubmission, notifyEditor } from './bekrafta.js';
import { synkaAgenter, loadKonfig, AGENTER_PA } from './_lib/agenter.js';
import { redigera, reservera, RESERV_USD, MAX_FORSOK } from './_lib/redigering.js';
import { listArticles, fmtSv, articleUrl, rebuildSite } from './_lib/publicering.js';
import { addSpend, loadSpend } from './_lib/claude.js';
import { runWatch } from './bevaka.js';

export const config = { maxDuration: 300 };

const authed = (request) => {
  const token = process.env.ADMIN_TOKEN;
  const h = request.headers.get('authorization') ?? '';
  return Boolean(token) && safeEqual(h, `Bearer ${token}`);
};

const publicView = ({ token, ip, ...rest }) => rest;

export async function GET(request) {
  if (!authed(request)) return json(401, { error: 'unauthorized' });
  const url = new URL(request.url);
  const action = url.searchParams.get('action');

  if (action === 'list') {
    const ids = await listSubmissionIds();
    const items = [];
    for (const { id } of ids.slice(0, Number(url.searchParams.get('limit') ?? 30))) {
      const s = await loadSubmission(id);
      if (s) items.push({ id, status: s.status, createdAt: s.createdAt, type: s.type, from: s.company || s.name, headline: s.headline, score: s.ai?.score ?? null, usd: s.kostnad?.usd ?? null, scoreMax: s.ai?.scoreMax ?? (s.ai?.score != null ? 5 : null), title: s.ai?.utkast?.title ?? null });
    }
    return json(200, { items });
  }

  if (action === 'get') {
    const id = await resolveId(url.searchParams.get('id'));
    const s = id && (await loadSubmission(id));
    return s ? json(200, publicView(s)) : json(404, { error: 'not found' });
  }

  if (action === 'agenter') return json(200, { pa: AGENTER_PA, ...(await loadKonfig()) });
  if (action === 'kostnad') return json(200, await loadSpend());
  if (action === 'ko') {
    const now = Date.now();
    const items = (await listArticles()).map((a) => ({ id: a.id.slice(0, 8), publishAt: a.publishAt, when: fmtSv(a.publishAt), live: new Date(a.publishAt).getTime() <= now, deployed: !!a.deployedAt, title: a.title, url: articleUrl(SITE, a) }));
    return json(200, { items });
  }

  if (action === 'file') {
    const p = url.searchParams.get('path') ?? '';
    if (!p.startsWith('inskick/')) return json(400, { error: 'bad path' });
    const r = await get(p, { access: 'private' });
    if (!r || r.statusCode !== 200) return json(404, { error: 'not found' });
    return new Response(r.stream, { headers: { 'content-type': r.blob.contentType } });
  }
  return json(400, { error: 'unknown action' });
}

export async function POST(request) {
  if (!authed(request)) return json(401, { error: 'unauthorized' });
  const d = await request.json().catch(() => ({}));

  // Redaktionens egna tips: en adress till förstahandskällan. Hämtas och granskas i bakgrunden.
  if (d.action === 'redaktion') {
    const url = String(d.url ?? '').trim();
    if (!/^https:\/\//.test(url)) return json(400, { error: 'url krävs' });
    const id = crypto.randomUUID();
    waitUntil(createFromSource(id, url, d).catch((e) => console.error('redaktion', url, e)));
    return json(202, { id, url });
  }
  // Kör AI-granskaren på ett sparat inskick (egen körning så att tiden räcker).
  if (d.action === 'process') {
    const s = await loadSubmission(String(d.id ?? ''));
    if (!s) return json(404, { error: 'not found' });
    waitUntil(processSubmission(s));
    return json(202, { ok: true });
  }
  // Skapar eller uppdaterar Jörgen, Åke och deras miljö. Kostar inget att köra.
  if (d.action === 'agenter') {
    try { return json(200, { pa: AGENTER_PA, ...(await synkaAgenter()) }); } catch (e) { return json(500, { error: e.message }); }
  }
  // Jörgen och Åke på ett utkast som väntar. Pengarna reserveras innan svaret går, så att dagstaket håller.
  if (d.action === 'redigera') {
    if (!AGENTER_PA) return json(409, { error: 'agenterna är avstängda (AGENTER)' });
    const s = await loadSubmission(String(d.id ?? ''));
    if (!s?.ai?.utkast) return json(404, { error: 'not found' });
    if (!kanRedigeras(s)) return json(409, { error: `status ${s.status}` });
    if (!(await reservera())) return json(200, { started: false, reason: 'dagens AI-tak räcker inte, försöker nästa morgon' });
    s.status = 'redigeras';
    s.redigering = { forsok: (s.redigering?.forsok ?? 0) + 1, startad: new Date().toISOString() };
    await saveSubmission(s);
    waitUntil(korRedigering(s));
    return json(202, { started: true });
  }
  // Provkörning på ett sparat inskick: ändrar inte inskicket, mejlar ingen, och räknas inte mot dagstaket utan har ett eget tak per körning.
  if (d.action === 'agenttest') {
    const id = await resolveId(d.id);
    const s = id && (await loadSubmission(id));
    if (!s?.ai?.utkast) return json(404, { error: 'not found' });
    const model = TESTMODELLER.includes(d.model) ? d.model : undefined;
    const kopia = { ...s, kostnad: {} };
    let resultat;
    try { resultat = await redigera(kopia, { model, tak: { jorgen: model ? 15 : 5, ake: 2 } }); } catch (e) { resultat = { error: e.message }; }
    const out = { id, model: model ?? 'standard', ...resultat, kostnad: kopia.kostnad };
    await put(`agenter/test/${id}-${model ?? 'standard'}-${Date.now()}.json`, JSON.stringify(out, null, 2), { access: 'private', contentType: 'application/json' });
    return json(200, out);
  }
  // Testar att sajten kan byggas om (kräver VERCEL_TOKEN).
  if (d.action === 'rebuild') {
    try { return json(200, { ok: true, deployment: await rebuildSite() }); } catch (e) { return json(500, { error: e.message }); }
  }
  if (d.action === 'bevaka') {
    waitUntil(runWatch({ dagar: Number(d.dagar) || 2, max: Number(d.max) || undefined }).then((r) => console.log('bevakning', JSON.stringify(r))).catch((e) => console.error('bevakning', e)));
    return json(202, { ok: true });
  }

  const id = await resolveId(d.id);
  const s = id && (await loadSubmission(id));
  if (!s) return json(404, { error: 'not found' });

  if (d.action === 'published') {
    s.status = 'published';
    s.publishedAt = new Date().toISOString();
    s.publishedUrl = String(d.url ?? '');
    s.publishedTitle = String(d.title ?? s.ai?.utkast?.title ?? s.headline);
    await saveSubmission(s);
    if (d.notify !== false && s.type !== 'redaktion') {
      await sendMail({
        to: s.email,
        subject: `Publicerat på camperland.se: ${s.publishedTitle}`,
        html: `<p>Hej ${esc(s.name)}!</p><p>Tack för ditt inskick. Nu har vi publicerat en nyhet om det:</p><p><a href="${esc(s.publishedUrl)}"><strong>${esc(s.publishedTitle)}</strong></a></p><p>Dela den gärna. Har du fler nyheter tar vi gärna emot dem på <a href="https://camperland.se/skicka-in">camperland.se/skicka-in</a>.</p><p>Hälsningar<br>Redaktionen, camperland.se</p>`,
        text: `Hej ${s.name}!\n\nNu har vi publicerat en nyhet om ditt inskick:\n${s.publishedTitle}\n${s.publishedUrl}\n\nRedaktionen, camperland.se`,
      });
    }
    return json(200, { ok: true });
  }
  if (d.action === 'reject') {
    s.status = 'rejected';
    await saveSubmission(s);
    return json(200, { ok: true });
  }
  return json(400, { error: 'unknown action' });
}

// Tillåt de första 8 tecknen av id:t, som i mejlet till redaktionen
async function resolveId(raw) {
  const v = String(raw ?? '').trim().toLowerCase();
  if (v.length >= 36) return v;
  if (v.length < 6) return null;
  const hit = (await listSubmissionIds()).find((x) => x.id.startsWith(v));
  return hit?.id ?? null;
}

const TESTMODELLER = ['claude-haiku-5-5', 'claude-sonnet-5-6'];

// Väntande utkast, eller en körning som dött utan att bli klar.
const kanRedigeras = (s) => s.status === 'vantar' || (s.status === 'redigeras' && Date.now() - new Date(s.redigering?.startad ?? 0).getTime() > 15 * 60e3);

async function korRedigering(s) {
  const fore = s.kostnad?.usd ?? 0;
  const { forsok } = s.redigering;
  try {
    const r = await redigera(s);
    s.redigering = { ...r, forsok };
    s.ai.utkast = r.utkast;
    delete s.redigering.utkast;
    s.status = 'draft';
  } catch (e) {
    console.error('Jörgen och Åke misslyckades', s.id, e);
    s.redigering = { forsok, fel: String(e.message ?? e) };
    // Efter sista försöket får ägaren utkastet ändå, med en tydlig varning om att stegen inte är gjorda.
    s.status = forsok >= MAX_FORSOK ? 'draft' : 'vantar';
  }
  await saveSubmission(s);
  await addSpend((s.kostnad?.usd ?? 0) - fore - RESERV_USD).catch((e) => console.error('kostnad', e));
  if (s.status === 'draft') await notifyEditor(s).catch((e) => console.error('Mejl till redaktionen misslyckades', e));
}

async function createFromSource(id, url, d) {
  let src;
  const kostnad = {};
  try { src = await extractSource(url, kostnad); } catch (e) {
    await addSpend(kostnad.usd);
    // Släpp adressen så att bevakningen kan försöka igen en annan gång.
    const seen = await loadSeen();
    seen.urls = seen.urls.filter((u) => u !== normUrl(url));
    await saveSeen(seen);
    throw e;
  }
  if (/^https:\/\//.test(src.url ?? '') && normUrl(src.url) !== normUrl(url)) d = { ...d, original: url }, url = src.url;
  const sub = {
    id, type: 'redaktion', sender: 'redaktion', status: 'verified',
    createdAt: new Date().toISOString(), verifiedAt: new Date().toISOString(),
    name: 'Redaktionens bevakning', email: '', phone: '',
    company: d.kalla || src.kalla || new URL(url).hostname, link: url,
    headline: d.titel || src.titel, publicerad: src.publicerad || d.publicerad || '', language: src.sprak,
    body: src.text, images: [], token: randomToken(), reviewToken: randomToken(), kostnad,
  };
  await saveSubmission(sub);
  await addSpend(kostnad.usd);
  await keepForever(sub);
  const seen = await loadSeen();
  if (!seen.urls.includes(normUrl(url))) { seen.urls.push(normUrl(url)); await saveSeen(seen); }
  const r = await fetch(`${SITE}/api/admin`, { method: 'POST', headers: { authorization: `Bearer ${process.env.ADMIN_TOKEN}`, 'content-type': 'application/json' }, body: JSON.stringify({ action: 'process', id }) });
  if (!r.ok) throw new Error(`process ${r.status}`);
}
