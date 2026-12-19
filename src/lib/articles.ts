import { getCollection, type CollectionEntry } from 'astro:content';
import { sections, localePrefix, type Lang, type SectionKey } from '../i18n/config';

export type Article = CollectionEntry<'articles'>;

export const langOf = (a: Article) => a.id.split('/')[0] as Lang;
export const slugOf = (a: Article) => a.id.split('/').slice(1).join('/');

// Artiklar med datum i framtiden är schemalagda och kommer med först när sajten byggs om efter den tiden.
export const isLive = (a: Article, now = new Date()) => !a.data.draft && a.data.date <= now;

export async function getArticles(lang: Lang) {
  const all = await getCollection('articles', (a) => langOf(a) === lang && isLive(a));
  return all.sort((a, b) => b.data.date.getTime() - a.data.date.getTime());
}

export const articlePath = (a: Article) => {
  const lang = langOf(a);
  return `${localePrefix(lang)}/${sections[a.data.section as SectionKey].slug[lang]}/${slugOf(a)}`;
};

// Sorteras på views; utan statistik går redaktionens val (pick) och sedan nyast först.
export const mostRead = (list: Article[], n = 5) =>
  [...list].sort((a, b) => b.data.views - a.data.views || Number(b.data.pick) - Number(a.data.pick) || b.data.date.getTime() - a.data.date.getTime()).slice(0, n);

const tz = 'Europe/Stockholm';
const locales: Record<Lang, string> = { sv: 'sv-SE', de: 'de-DE' };

export const fmtTime = (d: Date, lang: Lang) =>
  new Intl.DateTimeFormat(locales[lang], { hour: '2-digit', minute: '2-digit', timeZone: tz }).format(d);

export const fmtDate = (d: Date, lang: Lang) =>
  new Intl.DateTimeFormat(locales[lang], { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: tz }).format(d);

export const dayKey = (d: Date) => new Intl.DateTimeFormat('sv-SE', { timeZone: tz }).format(d);

export const fmtDay = (d: Date, lang: Lang) =>
  new Intl.DateTimeFormat(locales[lang], { weekday: 'long', day: 'numeric', month: 'long', timeZone: tz }).format(d);

export function groupByDay(list: Article[]) {
  const groups: { key: string; date: Date; items: Article[] }[] = [];
  for (const a of list) {
    const key = dayKey(a.data.date);
    const g = groups.at(-1);
    if (g && g.key === key) g.items.push(a);
    else groups.push({ key, date: a.data.date, items: [a] });
  }
  return groups;
}
