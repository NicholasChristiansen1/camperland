import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { sectionKeys } from './i18n/config';

// En artikel = en markdown-fil i src/content/articles/<språk>/<slug>.md
const articles = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/articles' }),
  schema: z.object({
    title: z.string().max(140),
    lead: z.string(),
    date: z.coerce.date(),
    updated: z.coerce.date().optional(),
    section: z.enum(sectionKeys as [string, ...string[]]),
    sub: z.string().optional(),
    author: z.string().default('Camperlands redaktion'), // Reportage signeras Nicholas Christiansen
    image: z.string().optional(),
    imageAlt: z.string().optional(),
    imageCredit: z.string().optional(),
    source: z.string().optional(),
    sourceUrl: z.string().url().optional(),
    // Översättningsnyckel: samma värde på svenska och tyska versionen av en artikel
    translationKey: z.string().optional(),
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

export const collections = { articles };
