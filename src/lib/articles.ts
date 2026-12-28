import { getCollection, type CollectionEntry } from 'astro:content';
import { sections, sectionKeys, localePrefix, type Lang, type SectionKey } from '../i18n/config';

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

// Vinjetter som har minst en publicerad artikel. Tomma visas inte i menyn, sidfoten, sajtkartan eller Google.
export async function liveSections(lang: Lang) {
  const list = await getArticles(lang);
  return sectionKeys.filter((k) => list.some((a) => a.data.section === k));
}

// Ordstammar i texten, med Google-titeln räknad fem gånger eftersom den säger vad artikeln handlar om.
function wordCounts(a: Article) {
  const text = `${`${a.data.seoTitle ?? a.data.title} `.repeat(5)} ${a.data.title} ${a.data.sub ?? ''} ${(a.body ?? '').replace(/\]\([^)]*\)/g, ' ')}`;
  const count = new Map<string, number>();
  for (const w of text.toLowerCase().split(/[^a-zåäöæø]+/)) if (w.length > 3) count.set(w.slice(0, 6), (count.get(w.slice(0, 6)) ?? 0) + 1);
  return count;
}

// Ovanliga ord väger tyngst (tf-idf). Räknas en gång per bygge och lista.
const vectorCache = new Map<string, Map<string, Map<string, number>>>();
function vectorsFor(all: Article[]) {
  const key = all.map((a) => a.id).join();
  const cached = vectorCache.get(key);
  if (cached) return cached;
  const counts = new Map(all.map((a) => [a.id, wordCounts(a)]));
  const docs = new Map<string, number>();
  for (const c of counts.values()) for (const w of c.keys()) docs.set(w, (docs.get(w) ?? 0) + 1);
  const vectors = new Map<string, Map<string, number>>();
  for (const [id, c] of counts) {
    const v = new Map([...c].map(([w, n]) => [w, (1 + Math.log(n)) * Math.log(all.length / docs.get(w)!) ** 2]));
    const len = Math.hypot(...v.values()) || 1;
    vectors.set(id, new Map([...v].map(([w, x]) => [w, x / len])));
  }
  vectorCache.set(key, vectors);
  return vectors;
}

// Artiklar som ligger närmast i ämne: liknande ordval, plus lite extra för samma vinjett och undervinjett.
export function relatedTo(article: Article, all: Article[], n = 4) {
  const vectors = vectorsFor(all);
  const mine = vectors.get(article.id) ?? new Map<string, number>();
  const score = (a: Article) => {
    let s = a.data.section === article.data.section ? 0.02 : 0;
    if (a.data.sub && a.data.sub === article.data.sub) s += 0.03;
    for (const [w, x] of vectors.get(a.id)!) s += x * (mine.get(w) ?? 0);
    return s;
  };
  return all.filter((a) => a.id !== article.id).map((a) => ({ a, s: score(a) })).sort((x, y) => y.s - x.s).slice(0, n).map((x) => x.a);
}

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
