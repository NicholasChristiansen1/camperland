import { defineCollection } from 'astro:content';
import { glob, type Loader } from 'astro/loaders';
import { z } from 'astro/zod';
import { sectionKeys } from './i18n/config';

// En artikel = en markdown-fil i src/content/articles/<språk>/<slug>.md
// eller en godkänd AI-artikel i Vercel Blob (artiklar/<id>.json, se api/_lib/publicering.js).
// Blob-artiklar tas bara med när deras publiceringstid har passerat.
const files = glob({ pattern: '**/*.md', base: './src/content/articles' });
const loader: Loader = {
  name: 'artiklar',
  load: async (ctx) => {
    await files.load(ctx);
    if (!process.env.BLOB_READ_WRITE_TOKEN) return;
    const { list, get } = await import('@vercel/blob');
    const now = new Date();
    let cursor: string | undefined, n = 0;
    do {
      const page = await list({ prefix: 'artiklar/', cursor, limit: 1000 });
      for (const b of page.blobs) {
        const r = await get(b.pathname, { access: 'private', useCache: false }).catch(() => null);
        if (!r || r.statusCode !== 200) continue;
        const a = JSON.parse(await new Response(r.stream).text());
        if (!a.publishAt || new Date(a.publishAt) > now) continue;
        // Ingen artikel utan bild (ägarens regel): hoppa över och varna.
        if (!a.image || !a.imageCredit) { ctx.logger.warn(`${a.slug}: saknar bild, publiceras inte`); continue; }
        const id = `sv/${a.slug}`;
        if (ctx.store.has(id)) continue; // en markdown-fil med samma adress vinner
        const data = await ctx.parseData({ id, data: {
          title: a.title, seoTitle: a.seoTitle || undefined, lead: a.lead, date: a.publishAt, updated: a.updatedAt, section: a.section, sub: a.sub || undefined,
          image: a.image, imageAlt: a.imageAlt, imageCredit: a.imageCredit, source: a.source, sourceUrl: a.sourceUrl,
          translationKey: a.slug, inskick: a.id,
        } });
        ctx.store.set({ id, data, body: a.body, rendered: await ctx.renderMarkdown(a.body), digest: ctx.generateDigest(a) });
        n++;
      }
      cursor = page.hasMore ? page.cursor : undefined;
    } while (cursor);
    ctx.logger.info(`${n} schemalagda artiklar från Blob`);
  },
};
const articles = defineCollection({
  loader,
  schema: z.object({
    title: z.string().max(140),
    // Titel i Google och i webbläsarfliken: säger vad artikeln handlar om med ord som folk söker på.
    // Rubriken på sajten och Facebook är fortfarande title. Saknas fältet används title.
    seoTitle: z.string().max(65).optional(),
    lead: z.string(),
    // Rutan "Kort svar" under ingressen: 1–3 raka meningar med svaret och siffrorna, för läsare och AI-sök.
    kortsvar: z.string().max(420).optional(),
    date: z.coerce.date(),
    updated: z.coerce.date().optional(),
    section: z.enum(sectionKeys as [string, ...string[]]),
    sub: z.string().optional(),
    author: z.string().default('Camperlands redaktion'), // Reportage signeras Nicholas Christiansen
    // Varje artikel MÅSTE ha minst en bild (ägarens regel 2026-12-19). Bygget fallerar annars.
    image: z.string({ message: 'Varje artikel måste ha en bild (image)' }).min(1),
    imageAlt: z.string({ message: 'imageAlt saknas' }).min(1),
    imageCredit: z.string({ message: 'imageCredit saknas, skriv "Namn / Unsplash"' }).min(1),
    source: z.string().optional(),
    sourceUrl: z.string().url().optional(),
    // Översättningsnyckel: samma värde på svenska och tyska versionen av en artikel
    translationKey: z.string().optional(),
    // Räknare eller quiz i artikeln. Visas där texten har <!--verktyg-->, annars efter texten.
    verktyg: z.enum(['lastvikt', 'slap', 'skatt', 'vagavgift', 'quiz']).optional(),
    // Platshållare tills riktig besöksstatistik kopplas in
    views: z.number().default(0),
    pick: z.boolean().default(false),
    example: z.boolean().default(false),
    draft: z.boolean().default(false),
    sponsored: z.boolean().default(false),
    // Id för inskicket artikeln bygger på (camperland.se/skicka-in)
    inskick: z.string().optional(),
  }),
});

// Landssidor (/resor/<land>): en fil per land i src/content/lander. Samlar reglerna och länkar till artiklarna.
// Priser och regler ses över varje nyår och inför sommaren; ändra då även kontrollerad.
const rad = z.object({ vad: z.string(), text: z.string() });
const lander = defineCollection({
  loader: glob({ pattern: '*.md', base: './src/content/lander' }),
  schema: z.object({
    land: z.string(),
    title: z.string().max(60),
    seoTitle: z.string().max(60),
    lead: z.string(),
    kortsvar: z.string().max(420),
    publicerad: z.coerce.date(),
    kontrollerad: z.coerce.date(),
    ordning: z.number(),
    image: z.string().min(1), imageAlt: z.string().min(1), imageCredit: z.string().min(1),
    // Vad som skiljer sig från Sverige: fråga, svenska svaret, landets svar (utelämnas för Sverige)
    skillnad: z.array(z.object({ vad: z.string(), hemma: z.string(), dar: z.string() })).optional(),
    // Reglerna för läsarens eget fordon
    ekipage: z.object({ latt: z.array(rad), tung: z.array(rad), husvagn: z.array(rad) }),
    // Artiklar om landet (slug), viktigast först. Visas när de är publicerade.
    artiklar: z.array(z.string()),
    // Broar och länder som är ikryssade i vägavgiftsräknaren. Visas vid <!--verktyg-->.
    raknare: z.array(z.enum(['oresund', 'storabalt', 'tyskland', 'osterrike', 'schweiz', 'norge'])).optional(),
    draft: z.boolean().default(false),
  }),
});

export const collections = { articles, lander };
