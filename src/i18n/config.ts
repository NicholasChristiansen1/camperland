// All text och alla vinjetter per språk. Lägg till ett språk genom att fylla i en ny nyckel.
export const languages = { sv: 'Svenska', de: 'Deutsch' } as const;
export type Lang = keyof typeof languages;
export const defaultLang: Lang = 'sv';

// Språk som är publicerade. Lägg till 'de' när den tyska versionen har innehåll.
export const liveLangs: Lang[] = ['sv'];

export type SectionKey =
  | 'nyheter' | 'prylar' | 'kopguider' | 'resor' | 'tester'
  | 'teknik' | 'gor-det-sjalv' | 'nyborjarskolan' | 'lagar' | 'massor'
  | 'statistik' | 'kronika' | 'lasarnas-resor' | 'reportage';

type SectionDef = { label: Record<Lang, string>; slug: Record<Lang, string>; inMenu?: boolean; subs?: Record<Lang, string[]> };

export const sections: Record<SectionKey, SectionDef> = {
  nyheter: { inMenu: true, label: { sv: 'Nyheter', de: 'Neuheiten' }, slug: { sv: 'nyheter', de: 'neuheiten' },
    subs: { sv: ['Produktnytt', 'Branschnytt', 'Modellår 2027', 'Återkallelser'], de: ['Produktneuheiten', 'Branche', 'Modelljahr 2027', 'Rückrufe'] } },
  prylar: { inMenu: true, label: { sv: 'Prylar', de: 'Zubehör' }, slug: { sv: 'prylar', de: 'zubehoer' } },
  kopguider: { inMenu: true, label: { sv: 'Köpguider', de: 'Kaufberatung' }, slug: { sv: 'kopguider', de: 'kaufberatung' } },
  resor: { inMenu: true, label: { sv: 'Resor & ställplatser', de: 'Reiseziele & Stellplätze' }, slug: { sv: 'resor', de: 'reiseziele' } },
  tester: { inMenu: true, label: { sv: 'Tester', de: 'Tests' }, slug: { sv: 'tester', de: 'tests' } },
  teknik: { label: { sv: 'Teknik', de: 'Technik' }, slug: { sv: 'teknik', de: 'technik' } },
  'gor-det-sjalv': { label: { sv: 'Gör det själv', de: 'Selbermachen' }, slug: { sv: 'gor-det-sjalv', de: 'selbermachen' } },
  nyborjarskolan: { label: { sv: 'Nybörjarskolan', de: 'Einsteiger' }, slug: { sv: 'nyborjarskolan', de: 'einsteiger' } },
  lagar: { label: { sv: 'Lagar & regler', de: 'Recht & Regeln' }, slug: { sv: 'lagar-och-regler', de: 'recht-und-regeln' } },
  massor: { label: { sv: 'Mässor & event', de: 'Messen & Events' }, slug: { sv: 'massor', de: 'messen' } },
  statistik: { label: { sv: 'Statistik', de: 'Statistik' }, slug: { sv: 'statistik', de: 'statistik' } },
  kronika: { label: { sv: 'Krönika', de: 'Kolumne' }, slug: { sv: 'kronika', de: 'kolumne' } },
  'lasarnas-resor': { label: { sv: 'Läsarnas resor', de: 'Leserreisen' }, slug: { sv: 'lasarnas-resor', de: 'leserreisen' } },
  // Längre texter som bygger på egna intervjuer. Arbetsflödet står i REPORTAGE.md.
  reportage: { inMenu: true, label: { sv: 'Reportage', de: 'Reportagen' }, slug: { sv: 'reportage', de: 'reportagen' } },
};

// Kort presentation som visas överst på vinjettsidan
export const sectionIntro: Partial<Record<SectionKey, Partial<Record<Lang, string>>>> = {
  nyheter: { sv: 'Nya husbilar, priser, återkallelser och branschnyheter. Vi skriver om det som påverkar dig som äger eller drömmer om en husbil, husvagn eller campervan.' },
  prylar: { sv: 'Tillbehör och utrustning som gör skillnad på resan. Här läser du vad som är värt pengarna och vad du kan lämna hemma.' },
  kopguider: { sv: 'Ska du köpa, sälja eller hyra husbil? Guiderna hjälper dig att välja storlek, räkna på kostnaden och hitta felen innan du skriver på.' },
  resor: { sv: 'Ställplatser, vägtullar, färjor och regler i länderna dit svenska husbilar åker. Läs på innan du kör.' },
  teknik: { sv: 'El, gasol, värme och ventilation i husbil och husvagn. Vi förklarar hur det fungerar och vad du ska välja.' },
  'gor-det-sjalv': { sv: 'Underhåll och reparationer som du klarar själv. Steg för steg, och med besked om när du ska ringa en verkstad.' },
  nyborjarskolan: { sv: 'Ny med husbil, husvagn eller campervan? Börja här. Vi går igenom orden, vikterna, första natten och allt som andra tar för givet.' },
  lagar: { sv: 'Körkort, vikter, skatt, parkering och trafikregler för husbil och husvagn, i Sverige och utomlands. Med länkar till källorna.' },
  massor: { sv: 'Mässor och evenemang för dig som gillar husbil och husvagn. Datum, nyheter och tips inför besöket.' },
  statistik: { sv: 'Hur många husbilar säljs, och åt vilket håll pekar kurvan? Siffror från Sverige och Europa, förklarade på vanlig svenska.' },
  reportage: {
    sv: 'Människorna bakom ratten. Vi träffar husbilsägare, byggare, ställplatsvärdar och andra som lever med och av husbilen, och låter dem berätta.',
    de: 'Die Menschen hinter dem Steuer. Wir treffen Wohnmobilbesitzer, Selbstausbauer und Stellplatzbetreiber und lassen sie erzählen.',
  },
};
// Titel och beskrivning i Google för vinjettsidorna. Saknas en vinjett används namnet och den allmänna beskrivningen.
export const sectionSeo: Partial<Record<SectionKey, Partial<Record<Lang, string>>>> = {
  nyheter: { sv: 'Husbilsnyheter: nya modeller, priser och återkallelser' },
  prylar: { sv: 'Tillbehör till husbil, husvagn och campervan' },
  kopguider: { sv: 'Köpa husbil: guider om val, kostnad och begagnat' },
  resor: { sv: 'Resa med husbil: ställplatser, vägtullar och resmål' },
  teknik: { sv: 'Teknik i husbilen: el, gasol, värme och ventilation' },
  'gor-det-sjalv': { sv: 'Sköta och laga husbilen själv: guider steg för steg' },
  nyborjarskolan: { sv: 'Husbil för nybörjare: guider som får dig i gång' },
  lagar: { sv: 'Regler för husbil: körkort, vikt, skatt och parkering' },
  massor: { sv: 'Husbilsmässor: datum, nyheter och tips' },
  statistik: { sv: 'Statistik om husbilar i Sverige och Europa' },
};
export const sectionKeys = Object.keys(sections) as SectionKey[];

export const ui = {
  sv: {
    'site.tagline': 'Nyheter om husbil, campervan och husvagn',
    'site.description': 'camperland.se – senaste nytt om husbilar, campervans, prylar, ställplatser och regler. Varje dag.',
    'nav.tips': 'Tipsa oss',
    'nav.more': 'Fler ämnen',
    'home.latest': 'Senaste nytt',
    'home.popular': 'Mest lästa',
    'home.picks': 'Redaktionen tipsar',
    'home.tests': 'Tester',
    'home.guides': 'Köpguider',
    'article.source': 'Källa',
    'article.example': 'Exempelartikel',
    'article.more': 'Fler nyheter',
    'article.related': 'Läs också',
    'article.next': 'Läs härnäst',
    'home.tools': 'Räkna och testa',
    'article.share': 'Dela på Facebook',
    'ad.label': 'Annons',
    'day.today': 'Idag',
    'day.yesterday': 'Igår',
    'footer.about': 'Om camperland.se',
    'footer.advertise': 'Annonsera',
    'footer.submit': 'Skicka in pressmeddelande',
    'footer.privacy': 'Integritetspolicy',
    'footer.publisher': 'Ansvarig utgivare',
    'empty.section': 'Inga artiklar här ännu. Snart kommer det mer.',
  },
  de: {
    'site.tagline': 'Nachrichten rund um Wohnmobil, Camper und Wohnwagen',
    'site.description': 'camperland – aktuelle Nachrichten zu Wohnmobilen, Campervans, Zubehör, Stellplätzen und Regeln.',
    'nav.tips': 'Tipp senden',
    'nav.more': 'Weitere Themen',
    'home.latest': 'Neueste Meldungen',
    'home.popular': 'Meistgelesen',
    'home.picks': 'Redaktionstipps',
    'home.tests': 'Tests',
    'home.guides': 'Kaufberatung',
    'article.source': 'Quelle',
    'article.example': 'Beispielartikel',
    'article.more': 'Weitere Meldungen',
    'article.related': 'Lesen Sie auch',
    'article.next': 'Als Nächstes',
    'home.tools': 'Rechner und Quiz',
    'article.share': 'Auf Facebook teilen',
    'ad.label': 'Anzeige',
    'day.today': 'Heute',
    'day.yesterday': 'Gestern',
    'footer.about': 'Über camperland',
    'footer.advertise': 'Werbung',
    'footer.submit': 'Pressemitteilung senden',
    'footer.privacy': 'Datenschutz',
    'footer.publisher': 'Verantwortlich',
    'empty.section': 'Hier gibt es noch keine Artikel.',
  },
} as const;

export type UiKey = keyof (typeof ui)['sv'];
export const t = (lang: Lang, key: UiKey) => ui[lang][key] ?? ui.sv[key];

// Sökvägar per språk för fasta sidor
export const pagePaths: Record<string, Record<Lang, string>> = {
  submit: { sv: '/skicka-in', de: '/einsenden' },
  advertise: { sv: '/annonsera', de: '/werbung' },
  about: { sv: '/om-oss', de: '/ueber-uns' },
  privacy: { sv: '/integritetspolicy', de: '/datenschutz' },
};

export const localePrefix = (lang: Lang) => (lang === defaultLang ? '' : `/${lang}`);
export const pagePath = (lang: Lang, page: keyof typeof pagePaths) => localePrefix(lang) + pagePaths[page][lang];
export const sectionPath = (lang: Lang, key: SectionKey) => `${localePrefix(lang)}/${sections[key].slug[lang]}`;
export const homePath = (lang: Lang) => localePrefix(lang) || '/';
