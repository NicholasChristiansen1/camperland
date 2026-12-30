// IndexNow: talar om för Bing (och andra sökmotorer som är med) att en sida är ny eller ändrad.
// Gratis och utan konto. Nyckeln är offentlig och ska ligga som public/<nyckel>.txt.
// Körs av samma cron som Facebook, 30 minuter efter varje publiceringstid, när sidan redan syns.
import { put, get } from '@vercel/blob';
import { SITE } from './common.js';

export const INDEXNOW_KEY = 'b383c9058b3ef8a609d05bed9d29c606';
const LOGG = 'indexnow/skickade.json';

async function loadLogg() {
  const r = await get(LOGG, { access: 'private', useCache: false });
  if (!r) return {}; // finns inte än: första körningen skickar alla artiklar
  if (r.statusCode !== 200) throw new Error(`indexnow-logg ${r.statusCode}`);
  return JSON.parse(await new Response(r.stream).text());
}

// Artiklar som inte har skickats, eller som har fått ett nytt uppdateringsdatum sedan sist.
export const attSkicka = (artiklar, logg) => artiklar.filter((a) => a.url && logg[a.url] !== (a.updated ?? a.date));

export async function pingIndexNow() {
  const res = await fetch(`${SITE}/artiklar.json`, { headers: { 'cache-control': 'no-cache' } });
  if (!res.ok) throw new Error(`artiklar.json ${res.status}`);
  const logg = await loadLogg();
  const nya = attSkicka(await res.json(), logg);
  if (!nya.length) return { skickade: 0 };
  const svar = await fetch('https://api.indexnow.org/indexnow', {
    method: 'POST',
    headers: { 'content-type': 'application/json; charset=utf-8' },
    body: JSON.stringify({ host: new URL(SITE).host, key: INDEXNOW_KEY, keyLocation: `${SITE}/${INDEXNOW_KEY}.txt`, urlList: nya.map((a) => a.url) }),
  });
  if (!svar.ok) throw new Error(`IndexNow ${svar.status}`); // inget loggas, så nästa körning försöker igen
  for (const a of nya) logg[a.url] = a.updated ?? a.date;
  await put(LOGG, JSON.stringify(logg, null, 1), { access: 'private', contentType: 'application/json', addRandomSuffix: false, allowOverwrite: true });
  return { skickade: nya.length };
}
