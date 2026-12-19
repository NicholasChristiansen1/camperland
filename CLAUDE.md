# camperland.se – instruktioner för Claude

Ägaren styr sajten via Claude och skriver på svenska. Svara på svenska.

- Statisk Astro-sajt, deploy via Vercel vid push till `main`.
- Artiklar är markdown i `src/content/articles/<språk>/`. Fälten finns i `src/content.config.ts`, mall i README.md.
- Rubrikstil: kort och laddad som carup.se/nu.se. Lockbete, tankstreck eller kolon, sedan detaljen. Gärna pris eller siffra.
- Skriv alltid nytt innehåll. Skriv aldrig om konkurrenters texter (t.ex. alltomhusbilen.se).
- Påstå inga fakta om verkliga företag, produkter eller regler utan källa. Ange `source`/`sourceUrl` när texten bygger på ett pressmeddelande.
- Reportage (egna intervjuer, vinjetten `reportage`): följ `REPORTAGE.md`. Transkriberingar läggs aldrig i repot.
- AI publicerar aldrig på egen hand: lägg nya artiklar som `draft: true` eller i en PR tills ägaren har godkänt, om ägaren inte uttryckligen sagt "publicera".
- Vinjetter, menyn och språktexter ändras i `src/i18n/config.ts`. Fasta inställningar i `src/site.config.ts`.
- Kör `npm run build` innan push; bygget får inte ha fel.

## Inskick via formuläret (AI-flödet)
Flöde: /skicka-in → bilder till privat Vercel Blob → bekräftelsemejl till avsändaren → `api/bekrafta.js` låter Claude (claude-opus-5-5) betygsätta 1–5 och skriva utkast → mejl till redaktion@ med betyg, utkast och kort-id. Obekräftade inskick raderas efter 7 dagar.

Hantera inskick med `node scripts/inskick.mjs` (kräver `.admin-token.local` med `ADMIN_TOKEN=…`, gitignorerad; känsliga Vercel-variabler går inte att hämta med `vercel env pull`. Saknas filen: generera ny token, `vercel env add ADMIN_TOKEN production --force --sensitive`, samma för preview, driftsätt om). I molnsandlådan: kör med `NODE_USE_ENV_PROXY=1 NODE_EXTRA_CA_CERTS=~/.ccr/ca-bundle.crt`.
- `list` / `show <id>` – id kan vara de 8 första tecknen.
- När ägaren säger "publicera inskick <id>": `publish <id>` skriver artikeln och bilden, `npm run build`, committa, pusha, `vercel deploy --prod`, och därefter `notify <id> <url>` så att avsändaren får länken.
- `reject <id>` – avslå.
