// Redaktionens API. Används av Claude via scripts/inskick.mjs. Kräver ADMIN_TOKEN.
import { get } from '@vercel/blob';
import { json, esc, safeEqual, loadSubmission, saveSubmission, listSubmissionIds, sendMail } from './_lib/common.js';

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
      if (s) items.push({ id, status: s.status, createdAt: s.createdAt, type: s.type, from: s.company || s.name, headline: s.headline, score: s.ai?.score ?? null, scoreMax: s.ai?.scoreMax ?? (s.ai?.score != null ? 5 : null), title: s.ai?.utkast?.title ?? null });
    }
    return json(200, { items });
  }

  if (action === 'get') {
    const id = await resolveId(url.searchParams.get('id'));
    const s = id && (await loadSubmission(id));
    return s ? json(200, publicView(s)) : json(404, { error: 'not found' });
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
  const id = await resolveId(d.id);
  const s = id && (await loadSubmission(id));
  if (!s) return json(404, { error: 'not found' });

  if (d.action === 'published') {
    s.status = 'published';
    s.publishedAt = new Date().toISOString();
    s.publishedUrl = String(d.url ?? '');
    s.publishedTitle = String(d.title ?? s.ai?.utkast?.title ?? s.headline);
    await saveSubmission(s);
    if (d.notify !== false) {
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
