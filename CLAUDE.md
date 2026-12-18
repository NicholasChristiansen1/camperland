# camperland.se – instruktioner för Claude

Ägaren styr sajten via Claude och skriver på svenska. Svara på svenska.

- Statisk Astro-sajt, deploy via Vercel vid push till `main`.
- Artiklar är markdown i `src/content/articles/<språk>/`. Fälten finns i `src/content.config.ts`, mall i README.md.
- Rubrikstil: kort och laddad som carup.se/nu.se. Lockbete, tankstreck eller kolon, sedan detaljen. Gärna pris eller siffra.
- Skriv alltid nytt innehåll. Skriv aldrig om konkurrenters texter (t.ex. alltomhusbilen.se).
- Påstå inga fakta om verkliga företag, produkter eller regler utan källa. Ange `source`/`sourceUrl` när texten bygger på ett pressmeddelande.
- AI publicerar aldrig på egen hand: lägg nya artiklar som `draft: true` eller i en PR tills ägaren har godkänt, om ägaren inte uttryckligen sagt "publicera".
- Vinjetter, menyn och språktexter ändras i `src/i18n/config.ts`. Fasta inställningar i `src/site.config.ts`.
- Kör `npm run build` innan push; bygget får inte ha fel.
