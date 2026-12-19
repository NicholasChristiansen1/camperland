// Veckobrevet: prenumeranter och utskick via Resend (kontakter + broadcasts).
// Kräver RESEND_NYHETSBREV_KEY (Resend-nyckel med full åtkomst; den vanliga RESEND_API_KEY får bara skicka mejl)
// och NYHETSBREV_SEGMENT (segment-id i Resend).
import { createHash, createHmac } from 'node:crypto';
import { put, get, del } from '@vercel/blob';
import { safeEqual } from './common.js';

export const SEGMENT = process.env.NYHETSBREV_SEGMENT ?? '3e9f7546-7bd8-4ca8-ae28-92d883710920';
export const NB_FROM = process.env.NYHETSBREV_FROM ?? 'camperland.se <veckobrev@mail.camperland.se>';
export const CONFIRM_TTL_DAYS = 7;
// Texten bredvid kryssrutan. Ändras den: höj versionen så att samtyckesloggen visar vad varje person godkände.
export const CONSENT_VERSION = '2026-12-18';
export const CONSENT_TEXT = 'Ja, skicka camperlands veckobrev till min e-post. Jag kan avsluta när som helst via länken i varje utskick.';

const key = () => {
  const k = process.env.RESEND_NYHETSBREV_KEY;
  if (!k) throw new Error('RESEND_NYHETSBREV_KEY saknas');
  return k;
};

export async function resend(method, path, body) {
  const res = await fetch(`https://api.resend.com${path}`, {
    method,
    headers: { authorization: `Bearer ${key()}`, 'content-type': 'application/json' },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

// Lägger till eller återaktiverar en prenumerant i veckobrevets segment.
export async function addSubscriber(email) {
  const created = await resend('POST', '/contacts', { email, unsubscribed: false, segments: [{ id: SEGMENT }] });
  if (created.ok) return;
  // Kontakten finns redan (t.ex. avslutade tidigare och anmäler sig igen).
  const e = encodeURIComponent(email);
  const upd = await resend('PATCH', `/contacts/${e}`, { unsubscribed: false });
  if (!upd.ok) throw new Error(`Resend kontakt ${created.status}/${upd.status}: ${JSON.stringify(created.data)}`);
  const seg = await resend('POST', `/contacts/${e}/segments/${SEGMENT}`);
  if (!seg.ok && seg.status !== 409) throw new Error(`Resend segment ${seg.status}: ${JSON.stringify(seg.data)}`);
}

// --- Väntande anmälningar och samtyckeslogg i Vercel Blob (privat) ---
const pendingPath = (token) => `nyhetsbrev/vantar/${token}.json`;
const consentPath = (email) => `nyhetsbrev/samtycke/${createHash('sha256').update(email).digest('hex')}.json`;
const opts = (ttlDays) => ({ access: 'private', contentType: 'application/json', addRandomSuffix: false, allowOverwrite: true, ...(ttlDays ? { ttlDays } : {}) });

export const savePending = (token, rec) => put(pendingPath(token), JSON.stringify(rec), opts(CONFIRM_TTL_DAYS));
export async function loadPending(token) {
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) return null;
  const r = await get(pendingPath(token), { access: 'private', useCache: false }).catch(() => null);
  if (!r || r.statusCode !== 200) return null;
  return JSON.parse(await new Response(r.stream).text());
}
export const deletePending = (token) => del(pendingPath(token)).catch(() => {});
export const saveConsent = (rec) => put(consentPath(rec.email), JSON.stringify(rec, null, 2), opts());

// Signatur för knappen "Skicka veckobrevet" i mejlet till redaktionen.
export const sign = (id) => createHmac('sha256', process.env.ADMIN_TOKEN ?? '').update(`veckobrev:${id}`).digest('base64url');
export const validSig = (id, sig) => Boolean(process.env.ADMIN_TOKEN) && safeEqual(sign(id), String(sig ?? ''));
