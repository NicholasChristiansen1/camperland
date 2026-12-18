// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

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
  integrations: [sitemap()],
});
