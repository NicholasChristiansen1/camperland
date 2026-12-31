// Lista över publicerade artiklar. Används av kvalitetskontrollen (dubbletter) och veckobrevet.
import { getArticles, articlePath } from '../lib/articles';
import { site } from '../site.config';

export async function GET() {
  const list = await getArticles('sv');
  const abs = (p: string) => new URL(p, `https://${site.domain}`).toString();
  return new Response(JSON.stringify(list.map((a) => ({
    title: a.data.title, date: a.data.date, updated: a.data.updated, lead: a.data.lead, section: a.data.section, views: a.data.views,
    url: abs(articlePath(a)), image: a.data.image ? abs(a.data.image) : undefined,
  }))), { headers: { 'content-type': 'application/json; charset=utf-8' } });
}
