import { getCollection, type CollectionEntry } from 'astro:content';
import { articlePath, type Article } from './articles';

export type Land = CollectionEntry<'lander'>;
export const landPath = (l: Land) => `/resor/${l.id}`;

export async function getLander() {
  const list = await getCollection('lander', (l) => !l.data.draft && l.data.publicerad <= new Date());
  return list.sort((a, b) => a.data.ordning - b.data.ordning);
}

// Länkar till artiklar som inte är publicerade än blir vanlig text, så att ingen hamnar på en tom sida.
// Är länken en egen mening ("Så planerar du.") tas hela meningen bort.
export function utanDodaLankar(html: string, live: Article[], lander: Land[]) {
  const finns = new Set([...live.map(articlePath), ...lander.map(landPath)]);
  const ok = (vag: string) => vag.split('/').length < 3 || finns.has(vag);
  return html
    .replace(/(?<=[.!?]) <a href="(\/[^"#]*)(?:#[^"]*)?"[^>]*>[^<]*<\/a>\./g, (hel, vag) => (ok(vag) ? hel : ''))
    .replace(/<a href="(\/[^"#]*)(?:#[^"]*)?"[^>]*>([\s\S]*?)<\/a>/g, (hel, vag, text) => (ok(vag) ? hel : text));
}
