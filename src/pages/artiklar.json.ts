// Lista över publicerade artiklar. Används av kvalitetskontrollen för att hitta dubbletter.
import { getArticles } from '../lib/articles';

export async function GET() {
  const list = await getArticles('sv');
  return new Response(JSON.stringify(list.map((a) => ({ title: a.data.title, date: a.data.date }))), {
    headers: { 'content-type': 'application/json; charset=utf-8' },
  });
}
