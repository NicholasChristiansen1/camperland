// Visar huvudbilden för en godkänd artikel. Bilderna ligger i den privata Blob-butiken, så sajten hämtar dem här.
import { get } from '@vercel/blob';
import { loadSubmission } from './_lib/common.js';
import { loadArticle } from './_lib/publicering.js';

export async function GET(request) {
  const id = new URL(request.url).searchParams.get('id') ?? '';
  const art = await loadArticle(id).catch(() => null);
  if (!art?.image || new Date(art.publishAt) > new Date()) return new Response('Hittades inte', { status: 404 });
  const sub = await loadSubmission(id);
  const main = sub?.images?.find((i) => i.width > i.height && i.credit?.trim());
  if (!main) return new Response('Hittades inte', { status: 404 });
  const r = await get(main.pathname, { access: 'private' });
  if (!r || r.statusCode !== 200) return new Response('Hittades inte', { status: 404 });
  return new Response(r.stream, { headers: { 'content-type': r.blob.contentType, 'cache-control': 'public, max-age=86400, s-maxage=31536000' } });
}
