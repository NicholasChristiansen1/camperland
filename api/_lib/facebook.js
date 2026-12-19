// Facebook-sidan: koppling (sidtoken) och automatisk delning av nya artiklar via Meta Graph API.
// Kräver FB_APP_ID och FB_APP_SECRET i Vercel. Sidtoken hämtas när ägaren loggar in via /api/facebook?koppla=1
// och sparas privat i Blob. Ingen AI används: inlägget är artikelns ingress plus länk.
import { createHmac } from 'node:crypto';
import { put, get } from '@vercel/blob';
import { safeEqual, SITE } from './common.js';

export const GRAPH = `https://graph.facebook.com/${process.env.FB_GRAPH_VERSION ?? 'v24.0'}`;
export const PAGE_ID = process.env.FB_PAGE_ID ?? '1569302482925750' // Graph-id för Camperland.se (inte profil-id:t 61597882286081 i adressfältet);
export const SCOPES = ['pages_show_list', 'pages_read_engagement', 'pages_manage_posts'];
export const REDIRECT = `${SITE}/api/facebook`;
const MAX_PER_RUN = Number(process.env.FB_MAX_PER_KORNING ?? 2);
const MAX_AGE_H = 48; // äldre artiklar delas inte (t.ex. hela arkivet första gången)

const opts = { access: 'private', contentType: 'application/json', addRandomSuffix: false, allowOverwrite: true };
async function readJson(path) {
  const r = await get(path, { access: 'private', useCache: false }).catch(() => null);
  if (!r || r.statusCode !== 200) return null;
  return JSON.parse(await new Response(r.stream).text());
}
export const loadConnection = () => readJson('facebook/koppling.json');
export const saveConnection = (c) => put('facebook/koppling.json', JSON.stringify(c), opts);
const loadShared = async () => (await readJson('facebook/delade.json')) ?? {};
const saveShared = (s) => put('facebook/delade.json', JSON.stringify(s, null, 1), opts);

// state i inloggningen: tidsstämpel signerad med appens hemlighet, giltig i 15 minuter.
const hmac = (s) => createHmac('sha256', process.env.FB_APP_SECRET ?? '').update(s).digest('base64url');
export const makeState = () => { const t = String(Date.now()); return `${t}.${hmac(t)}`; };
export function validState(state) {
  const [t, sig] = String(state ?? '').split('.');
  return Boolean(process.env.FB_APP_SECRET) && safeEqual(hmac(t ?? ''), sig ?? '') && Date.now() - Number(t) < 15 * 60e3;
}

async function graph(method, path, params) {
  const url = new URL(`${GRAPH}${path}`);
  const init = { method };
  if (method === 'GET') for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  else init.body = new URLSearchParams(params);
  const res = await fetch(url, init);
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.error) {
    const e = new Error(data.error?.message ?? `Graph ${res.status}`);
    e.code = data.error?.code;
    throw e;
  }
  return data;
}

// Byter inloggningskoden mot en sidtoken som inte går ut (via en långlivad användartoken).
export async function connect(code) {
  const id = process.env.FB_APP_ID, secret = process.env.FB_APP_SECRET;
  const short = await graph('GET', '/oauth/access_token', { client_id: id, client_secret: secret, redirect_uri: REDIRECT, code });
  const long = await graph('GET', '/oauth/access_token', { grant_type: 'fb_exchange_token', client_id: id, client_secret: secret, fb_exchange_token: short.access_token });
  const pages = await graph('GET', '/me/accounts', { fields: 'id,name,access_token', limit: '100', access_token: long.access_token });
  const list = pages.data ?? [];
  // Sidan med rätt id, annars den enda sidan ägaren gav appen tillgång till.
  const page = list.find((p) => p.id === PAGE_ID) ?? (list.length === 1 ? list[0] : null);
  if (!page) return { ok: false, pages: (pages.data ?? []).map((p) => `${p.name} (${p.id})`) };
  await saveConnection({ pageId: page.id, pageName: page.name, token: page.access_token, connectedAt: new Date().toISOString() });
  return { ok: true, pageName: page.name };
}

// Text till inlägget: ingressen. Rubrik och bild visas av Facebooks länkförhandsvisning.
export const postText = (a) => (a.lead || a.title).trim();

// Delar artiklar som syns på sajten men inte delats än. Äldsta först, högst MAX_PER_RUN per körning.
export async function shareNew(now = new Date()) {
  const conn = await loadConnection();
  if (!conn?.token) return { skipped: 'inte kopplad' };
  const res = await fetch(`${SITE}/artiklar.json`, { headers: { 'cache-control': 'no-cache' } });
  if (!res.ok) throw new Error(`artiklar.json ${res.status}`);
  const shared = await loadShared();
  const fresh = (await res.json())
    .filter((a) => a.url && !shared[a.url])
    .filter((a) => { const t = new Date(a.date).getTime(); return t <= now.getTime() && now.getTime() - t < MAX_AGE_H * 3600e3; })
    .sort((a, b) => new Date(a.date) - new Date(b.date))
    .slice(0, MAX_PER_RUN);
  const done = [];
  for (const a of fresh) {
    const r = await graph('POST', `/${conn.pageId}/feed`, { message: postText(a), link: a.url, access_token: conn.token });
    shared[a.url] = { postId: r.id, at: now.toISOString() };
    await saveShared(shared);
    done.push({ url: a.url, postId: r.id });
  }
  return { shared: done };
}
