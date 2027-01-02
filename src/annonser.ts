// Egna annonsbanners (Startpartner). En rad per företag, bilden läggs i public/partner/.
// Bild: 640×360 px, jpg/png/webp. Samma bild används i sidokolumnen, i flödet och under artiklar.
// Finns flera annonser väljs de slumpvis vid varje sidvisning, varje annons högst en gång per sida.
// from och to är svenska datum och räknas med. Efter to försvinner annonsen av sig själv.
import { existsSync } from 'node:fs';

export interface Annons {
  company: string;
  image: string; // t.ex. '/partner/foretaget.jpg'
  alt: string; // det som står i bannern
  url: string;
  from: string; // 'ÅÅÅÅ-MM-DD'
  to: string;
}

export const annonser: Annons[] = [];

const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm' });

export function checkAnnons(a: Annons) {
  for (const d of [a.from, a.to]) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) throw new Error(`Annons ${a.company}: datumet "${d}" ska skrivas ÅÅÅÅ-MM-DD`);
  }
  if (a.to < a.from) throw new Error(`Annons ${a.company}: slutdatum före startdatum`);
  if (!a.url.startsWith('https://')) throw new Error(`Annons ${a.company}: länken ska börja med https://`);
  if (!a.image.startsWith('/partner/') || !existsSync(`public${a.image}`)) throw new Error(`Annons ${a.company}: bilden public${a.image} saknas`);
}

// Annonser som inte har gått ut. Startdatumet kontrolleras även i webbläsaren (se Base.astro).
export function currentAnnonser(): Annons[] {
  annonser.forEach(checkAnnons);
  return annonser.filter((a) => a.to >= today());
}

// Märker länken så att företaget ser besöken från oss i sin egen statistik.
export function annonsUrl(a: Annons): string {
  const u = new URL(a.url);
  u.searchParams.set('utm_source', 'camperland.se');
  u.searchParams.set('utm_medium', 'banner');
  return u.toString();
}
