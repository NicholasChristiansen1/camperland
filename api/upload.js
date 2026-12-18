// Ger webbläsaren en tillfällig nyckel för att ladda upp bilder direkt till Vercel Blob.
import { handleUpload } from '@vercel/blob/client';
import { json, ID_RE, UNVERIFIED_TTL_DAYS } from './_lib/common.js';

const TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml', 'application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'];

export async function POST(request) {
  const body = await request.json();
  try {
    const result = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname) => {
        const [root, id, kind] = pathname.split('/');
        if (root !== 'inskick' || !ID_RE.test(id ?? '') || !['bild', 'logo', 'bilaga'].includes(kind)) throw new Error('Ogiltig sökväg');
        return { allowedContentTypes: TYPES, maximumSizeInBytes: 15 * 1024 * 1024, addRandomSuffix: true, ttlDays: UNVERIFIED_TTL_DAYS };
      },
    });
    return json(200, result);
  } catch (e) {
    return json(400, { error: e.message });
  }
}
