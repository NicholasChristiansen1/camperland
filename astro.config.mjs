// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { readFileSync } from 'node:fs';

// Sajtkartan skrivs när sidorna är byggda. Den hoppar över sidor med noindex (tomma vinjetter)
// och hämtar artiklarnas uppdateringsdatum från sidans egna uppgifter (dateModified).
/** @param {import('@astrojs/sitemap').SitemapItem} item */
function serialize(item) {
  const path = new URL(item.url).pathname.replace(/\/$/, '') || '/index';
  let html = '';
  try { html = readFileSync(new URL(`./dist${path}.html`, import.meta.url), 'utf8'); } catch { return item; }
  if (/<meta name="robots" content="noindex/.test(html)) return undefined;
  const lastmod = html.match(/"dateModified":"([^"]+)"/)?.[1];
  return lastmod ? { ...item, lastmod } : item;
}

export default defineConfig({
  site: 'https://camperland.se',
  output: 'static',
  trailingSlash: 'never',
  build: { format: 'file' },
  i18n: {
    // Svenska är huvudspråk utan prefix. Tyska läggs på /de när den versionen startar.
    locales: ['sv', 'de'],
    defaultLocale: 'sv',
    routing: { prefixDefaultLocale: false },
  },
  integrations: [sitemap({ serialize })],
});
