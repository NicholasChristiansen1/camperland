// Delad kod för Vercel-funktionerna. Filer under api/_lib blir inte egna adresser.
import { put, get, list, setTtl } from '@vercel/blob';

export const SITE = process.env.SITE_URL ?? 'https://camperland.se';
export const FROM = process.env.SUBMISSIONS_FROM ?? 'camperland.se <inskick@mail.camperland.se>';
export const TO = process.env.SUBMISSIONS_TO ?? 'redaktion@camperland.se';
export const UNVERIFIED_TTL_DAYS = 7;
export const ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export const FREE_MAIL = ['gmail.com', 'googlemail.com', 'hotmail.com', 'hotmail.se', 'outlook.com', 'outlook.se', 'live.com', 'live.se', 'msn.com', 'yahoo.com', 'yahoo.se', 'icloud.com', 'me.com', 'aol.com', 'gmx.de', 'gmx.net', 'web.de', 'proton.me', 'protonmail.com'];

export const json = (status, body) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8' } });

export const html = (status, title, bodyHtml) =>
  new Response(
    `<!doctype html><html lang="sv"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} | camperland</title>
<style>body{font-family:system-ui,sans-serif;max-width:640px;margin:60px auto;padding:0 16px;line-height:1.5}a{color:#d7261e}h1{font-weight:900}</style></head>
<body><p><a href="/"><strong>camper<span style="color:#d7261e">land</span></strong></a></p><h1>${esc(title)}</h1>${bodyHtml}</body></html>`,
    { status, headers: { 'content-type': 'text/html; charset=utf-8' } },
  );

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export const randomToken = () => {
  const b = new Uint8Array(24);
  crypto.getRandomValues(b);
  return Buffer.from(b).toString('base64url');
};

export const safeEqual = (a, b) => {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  if (x.length !== y.length) return false;
  let r = 0;
  for (let i = 0; i < x.length; i++) r |= x[i] ^ y[i];
  return r === 0;
};

// --- Lagring i Vercel Blob (privat butik) ---
const pathFor = (id) => `inskick/${id}/inskick.json`;

export async function saveSubmission(sub, { ttlDays } = {}) {
  await put(pathFor(sub.id), JSON.stringify(sub, null, 2), {
    access: 'private', contentType: 'application/json', addRandomSuffix: false, allowOverwrite: true,
    ...(ttlDays ? { ttlDays } : {}),
  });
}

export async function loadSubmission(id) {
  if (!ID_RE.test(id)) return null;
  const r = await get(pathFor(id), { access: 'private', useCache: false }).catch(() => null);
  if (!r || r.statusCode !== 200) return null;
  return JSON.parse(await new Response(r.stream).text());
}

export async function listSubmissionIds() {
  const ids = [];
  let cursor;
  do {
    const page = await list({ prefix: 'inskick/', cursor, limit: 1000 });
    for (const b of page.blobs) if (b.pathname.endsWith('/inskick.json')) ids.push({ id: b.pathname.split('/')[1], uploadedAt: b.uploadedAt });
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  return ids.sort((a, b) => new Date(b.uploadedAt) - new Date(a.uploadedAt));
}

export async function keepForever(sub) {
  const paths = [pathFor(sub.id), ...(sub.images ?? []).map((i) => i.pathname), ...(sub.logo ? [sub.logo.pathname] : []), ...(sub.attachment ? [sub.attachment.pathname] : [])];
  await setTtl(paths, { ttlDays: null });
}

// --- E-post via Resend ---
export async function sendMail({ to, subject, html: body, text, replyTo }) {
  const key = process.env.RESEND_API_KEY;
  if (!key) throw new Error('RESEND_API_KEY saknas');
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
    body: JSON.stringify({ from: FROM, to: Array.isArray(to) ? to : [to], subject, html: body, text, ...(replyTo ? { reply_to: replyTo } : {}) }),
  });
  if (!res.ok) throw new Error(`Resend ${res.status}: ${await res.text()}`);
  return res.json();
}
