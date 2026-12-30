# camperland.se – instruktioner för Claude

Ägaren styr sajten via Claude och skriver på svenska. Svara på svenska.

- Statisk Astro-sajt, deploy via Vercel vid push till `main`.
- Artiklar är markdown i `src/content/articles/<språk>/`. Fälten finns i `src/content.config.ts`, mall i README.md.
- Rubrikstil: kort och laddad som carup.se/nu.se, 20–50 tecken. Lockbete, tankstreck eller kolon, sedan detaljen. Gärna pris eller siffra.
- Google-titel (`seoTitle`, ägarens beslut 2026-12-28): varje artikel ska ha en, högst 60 tecken. Den säger rakt vad artikeln handlar om med ord folk söker på (husbil, husvagn, modellnamn, land). Rubriken (`title`) är fortfarande lockbetet på sajten och Facebook.
- Sökämnen som styr nyhetsbevakningen ligger i `api/_lib/sokamnen.js`. Vinjettsidornas ingress och Google-titel ligger i `src/i18n/config.ts`. Tomma vinjetter döljs automatiskt tills de har en artikel.
- Skriv alltid nytt innehåll. Skriv aldrig om konkurrenters texter (t.ex. alltomhusbilen.se).
- Påstå inga fakta om verkliga företag, produkter eller regler utan källa. Ange `source`/`sourceUrl` när texten bygger på ett pressmeddelande.
- Bilder (ägarens regel 2026-12-19): varje artikel MÅSTE ha minst en bild, annars stoppar bygget (`scripts/kontrollera-bilder.mjs` + schemat) och granskningssidan går inte att godkänna. Produktnyhet: gärna två (huvudbild + produktbild i brödtexten). Reportage: minst fyra (huvudbild + tre i brödtexten). Utgå från gratisfoton på Unsplash eller Pexels (aldrig Unsplash+), eller pressbilder med rätt att använda. Bildtext bara "Foto: Namn / Unsplash" (`imageCredit: "Namn / Unsplash"`, Pexels eller företagsnamnet för pressbilder), ingen licenstext. Genrebilder får inte se ut att visa något annat än de gör (fel märke, fel mässa). Hämta och sätt bild med `node scripts/unsplash-bild.mjs <slug> <photo-id> "<Fotograf>" "<alt>"` (unsplash.com läses via WebFetch, bilden laddas från images.unsplash.com).
- Priser (ägarens regel 2026-12-19): sajten riktar sig till svenskar, så alla priser anges i svenska kronor. Räkna om utländska priser med dagens växelkurs, skriv "cirka" eller "ungefär" och gärna originalbeloppet inom parentes, t.ex. "cirka 750 000 kronor (65 900 euro)". Ange kurs och datum i källraden.
- Reportage (egna intervjuer, vinjetten `reportage`): följ `REPORTAGE.md`. Transkriberingar läggs aldrig i repot.
- AI publicerar aldrig på egen hand: lägg nya artiklar som `draft: true` eller i en PR tills ägaren har godkänt, om ägaren inte uttryckligen sagt "publicera".
- Vinjetter, menyn och språktexter ändras i `src/i18n/config.ts`. Fasta inställningar i `src/site.config.ts`.
- Räknare och quiz: sätt `verktyg: "lastvikt" | "slap" | "skatt" | "vagavgift" | "quiz"` i artikeln och `<!--verktyg-->` på egen rad där den ska synas (`src/components/verktyg/`, reglerna i `src/lib/rakna.ts`, vägavgifternas priser i `src/lib/vagavgifter.ts` som ses över varje nyår, frågorna i `src/lib/quiz.ts`; kör `node scripts/testa-rakna.mjs` efter ändringar). Startsidan visar de tre nyaste.
- Tid på sidan: `Base.astro` skickar sidvisningar av `/matt/30-sekunder` och `/matt/60-sekunder` till Vercel Analytics efter så lång synlig tid. Andelen = unika besökare på `/matt/60-sekunder` delat med alla. Räkna bort dem ur totala sidvisningar.
- Mindre bildstorlekar görs vid bygget (`scripts/bildstorlekar.mjs`), visa artikelbilder med `src/components/Bild.astro`.
- Kör `npm run build` innan push; bygget får inte ha fel.

## Inskick via formuläret (AI-flödet)
Flöde: /skicka-in → bilder till privat Vercel Blob → bekräftelsemejl till avsändaren → `api/bekrafta.js` låter Claude (claude-opus-5-5) betygsätta 1–5 och skriva utkast → kvalitetskontroll → mejl till redaktion@ med betyg, utkast och kort-id. Obekräftade inskick raderas efter 7 dagar.

Kvalitetsregler (`api/_lib/kvalitet.js`, ägaren bestämmer reglerna): 13 regler. 1–5 kontrolleras av kod (avsändare, bild ≥1600 px liggande med fotograf, rubrik 20–50 tecken med tankstreck/kolon, embargo, dubblett 30 dagar). Inga längdkrav på ingress eller brödtext (ägarens beslut). 6–11 av en separat AI-granskare mot originalet (fakta, citat, relevans, reklamspråk, svenska, rubrik håller). 12 = nyhetsstjärnan (ägarens 5 element: tajming, påverkan, närhet, konflikt, överraskning, 1–3 poäng vardera, max 15) når minst 9 av 15 (60 %, ägarens beslut 2026-12-18; ändras med NEWS_MATRIX_MIN i Vercel). Poäng per element sparas för alla inskick och visas i mejl och sammandrag. 13 = avstämning mot andra sajters bevakning via webbsökning, dels brett, dels på sex externa svenska sajter som ägaren valt (alltomhusbilen.se, husvagnochcamping.se, campingsverige.se, vibilagare.se, dagensps.se, HRF på mynewsdesk.com; lista `BEVAKNING` i kvalitet.js). Fakta jämförs, text kopieras aldrig. Hittas inget: "camperland.se först". Varje avvikelse utreds med en egen sökning efter förstahandskällan: bara om utkastet visar sig stämma går det vidare, annars skrivs det om och den omstridda uppgiften stryks. Fynd, avvikelser och utredningar står i mejlet. Totalpoängen färgas: 1–4 röd, 5–8 orange, 9–13 gul, 14–15 grön. Fallerar en regel som går att skriva om görs ett nytt utkast en gång. Bara utkast som klarar alla regler mejlas till ägaren; underkända (status `auto_rejected`) samlas i ett dagligt sammandrag (`api/sammandrag.js`, Vercel Cron 06:00 UTC, kräver CRON_SECRET).

### Nyheter och guider bedöms olika (ägarens beslut 2026-12-30)
- **Nyheter** (tidsbundna: något har hänt, ändras eller har ett datum): nyhetsstjärnan ovan, minst 9 av 15.
- **Guider** (råd som håller över tid): nytta och sökintresse i stället för nyhetsstjärnan. Fyra frågor à 1–3 poäng, max 12. Riktmärke 8, inget stopp: under 8 förbättras guiden eller byter vinkel innan den publiceras.
  - *Behov*: 1 = få läsare eller sällan, 2 = en tydlig grupp, 3 = nästan alla med husbil eller husvagn.
  - *Vinst*: 1 = bekvämlighet, 2 = sparar pengar eller besvär, 3 = skyddar mot stora kostnader, böter eller fara.
  - *Konkret hjälp*: 1 = allmänna råd, 2 = tydliga råd med exempel, 3 = steg, siffror eller checklista att använda direkt.
  - *Sökintresse*: 1 = Google föreslår ingen passande sökning, 2 = en till fyra passande sökförslag, 3 = minst fem passande sökförslag, eller sökningen syns i Search Console eller ökar i Google Trends.
- Sökförslag visar att folk söker, inte hur många. Hitta aldrig på söksiffror, skriv vad poängen bygger på. Räkna inte sökningar som vill ha annonser eller en plats att hyra. Förslagen hämtas gratis med WebFetch: `https://suggestqueries.google.com/complete/search?client=firefox&hl=sv&gl=se&q=<ord>`.
- Uppdelningen gäller artiklar som skrivs i projektet. Automatiska inskick går fortfarande alltid genom nyhetsstjärnan (regel 12).

Hantera inskick med `node scripts/inskick.mjs` (kräver `.admin-token.local` med `ADMIN_TOKEN=…`, gitignorerad; känsliga Vercel-variabler går inte att hämta med `vercel env pull`. Saknas filen: generera ny token, `vercel env add ADMIN_TOKEN production --force --sensitive`, samma för preview, driftsätt om). I molnsandlådan: kör med `NODE_USE_ENV_PROXY=1 NODE_EXTRA_CA_CERTS=~/.ccr/ca-bundle.crt`.
- `list` / `show <id>` – id kan vara de 8 första tecknen.
- När ägaren säger "publicera inskick <id>": `publish <id>` skriver artikeln och bilden, `npm run build`, committa, pusha, `vercel deploy --prod`, och därefter `notify <id> <url>` så att avsändaren får länken.
- `reject <id>` – avslå.

AI-skribenten bestämmer först vinkeln (vad ändras för läsaren: plånbok, resa, husbil, rättigheter) och bygger rubriken på den mest konkreta uppgiften. Vinkel och två alternativa rubriker visas i mejlet och på granskningssidan. Reglerna står i `SYSTEM` i `api/_lib/ai.js` och urvalet i `FIND_SYSTEM` i `api/_lib/bevakning.js`.

## Bevakning, godkännande och schemaläggning (mål: ca 50 artiklar i veckan)
- `api/bevaka.js` (AVSTÄNGD sedan 2026-12-30, slås på med `BEVAKNING_PA=1` i Vercel; nyheterna bevakas i stället i projektet. Vercel Cron 05 UTC, en roterande källgrupp per dag): Claude söker nya nyheter hos förstahandskällor (`KALLOR` i `api/_lib/bevakning.js`: tillverkare, HRF, CIVD, myndigheter, återkallelser, mässor). Konkurrenter är aldrig källor. Varje ny adress hämtas med web_fetch och går som inskick av typen `redaktion` genom samma AI-granskare och 13 regler. Bild krävs inte för `redaktion` (sätt REDAKTION_KRAVER_BILD=1 för att kräva). Tak: BEVAKA_MAX_PER_DAG (standard 2) och AI_DAGSBUDGET_USD (standard 0,10 USD om dagen, räknas i Blob `kostnad/dagar.json`). Ägaren har en liten API-kredit: Sonnet skriver, Haiku gör resten (`api/_lib/claude.js`). Testa aldrig på dyra modeller.
- Mejlet [Klar för godkännande] har knappen "Granska och godkänn" (`api/granska.js`): ägaren kan ändra rubrik, ingress och text och godkänner med en knapp. Artikeln sparas i Blob (`artiklar/<id>.json`) på nästa lediga publiceringstid.
- Publiceringstider: PUBLISH_SLOTS (standard 07, 09, 11, 13, 15, 17, 19 svensk tid), tidigast LAUNCH_AT (standard 2026-12-19 07:00, alltså redan passerad). `src/content.config.ts` läser Blob-artiklarna vid bygget och tar bara med de vars tid passerat. Markdown-artiklar med framtida `date` döljs på samma sätt.
- `api/publicera.js` (Vercel Cron 06–18 UTC varannan timme) bygger om sajten via Vercels API när en tid passerats och mejlar avsändaren länken. Kräver VERCEL_TOKEN i Vercel (skapas av ägaren).
- `node scripts/inskick.mjs bevaka [dagar] [max]` kör bevakningen direkt, `tips <url> [källa]` granskar en egen källa, `ko` visar schemat.

## Veckobrevet
Anmälan i sidokolumnen, under varje artikel och på /nyhetsbrev (`src/components/Newsletter.astro`). Dubbel bekräftelse via `api/nyhetsbrev.js`; bekräftade prenumeranter läggs i Resend-segmentet "Veckobrev camperland.se" och samtycket loggas i Blob `nyhetsbrev/samtycke/`. Fredagar 06 UTC lägger `api/veckobrev.js` veckans artiklar i ett broadcast-utkast i Resend och mejlar redaktion@ en knapp "Granska och skicka". Inget går till prenumeranterna förrän ägaren trycker. Kräver `RESEND_NYHETSBREV_KEY` (Resend-nyckel med full åtkomst). Resends gratisnivå: 1 000 kontakter för utskick, 100 transaktionsmejl per dag (bekräftelsemejlen räknas där).

## Facebook-sidan
Sidan "Camperland.se" (Graph-id 1569302482925750, FB_PAGE_ID; 61597882286081 i adressfältet är profil-id:t och fungerar inte i API:t). `api/facebook.js` delar nya artiklar automatiskt (Vercel Cron 30 minuter efter varje publiceringstid): en kort AI-skriven text (Haiku, inom dagstaket; annars ingressen) och länken, högst 2 per körning (FB_MAX_PER_KORNING), bara artiklar från de senaste 48 timmarna, redan delade loggas i Blob `facebook/delade.json`. Kostnad cirka 0,0001 USD per inlägg. Kräver FB_APP_ID och FB_APP_SECRET i Vercel; ägaren kopplar sidan en gång via `/api/facebook?koppla=1` (sidtoken sparas i Blob `facebook/koppling.json`). `/api/facebook?status=1` visar kopplingen. `/api/facebook?dela=/vinjett/slug` låter ägaren dela en viss artikel direkt (kräver Facebook-inloggning som sidans admin). Bryts den mejlas redaktion@ en länk för att koppla om.

Egna bildinlägg (utan länk) ligger i `api/_lib/egna-inlagg.js` med tid, text och bild i `public/facebook/`. De läggs ut av samma cron vid första körningen efter `at` (hoppas över efter 14 timmar) och kräver ägarens godkännande före merge.
