# camperland.se

Svensk nyhetssajt om husbil, campervan och husvagn, byggd som carup.se och nu.se: ett långt nyhetsflöde, korta laddade rubriker, Mest lästa och annonser. Förberedd för en tysk version.

Byggd med [Astro](https://astro.build) som statisk sajt, driftas på Vercel.

## Kom igång

```bash
npm install
npm run dev      # http://localhost:4321
npm run build    # bygger till dist/
```

## Struktur

| Sökväg | Vad |
|---|---|
| `src/content/articles/sv/*.md` | Svenska artiklar, en fil per artikel |
| `src/content/articles/de/*.md` | Tyska artiklar (tom tills vidare) |
| `src/content.config.ts` | Vilka fält en artikel har |
| `src/i18n/config.ts` | Vinjetter, menyn, alla texter per språk, vilka språk som är live |
| `src/site.config.ts` | E-postadresser, AdSense-id, Facebook, ansvarig utgivare |
| `src/views/` | Startsida, vinjettsida och artikelsida (delas av alla språk) |
| `src/pages/` | Svenska adresser, `src/pages/de/` tyska |
| `src/pages/skicka-in.astro` | Formuläret för pressmeddelanden och tips |
| `api/skicka-in.js` | Vercel-funktion som tar emot formuläret |

## Publicera en artikel

Skapa `src/content/articles/sv/<adress>.md`:

```markdown
---
title: "Rubrik i carup-stil – max 140 tecken"
seoTitle: "Titel i Google, högst 60 tecken, med ordet folk söker på"
lead: "Ingressen, en eller två meningar."
date: "2026-12-18T09:40:00+01:00"
section: "nyheter"          # se sections i src/i18n/config.ts
sub: "Produktnytt"          # frivillig
image: "/bilder/exempel.jpg"   # KRÄVS: varje artikel måste ha minst en bild (public/bilder/)
imageAlt: "Vad bilden visar"   # krävs
imageCredit: "Namn / Unsplash" # krävs, visas som "Foto: Namn / Unsplash"
source: "Pressmeddelande från X"
sourceUrl: "https://..."
pick: false                 # true = Redaktionen tipsar
views: 0                    # platshållare tills besöksstatistik kopplas in
translationKey: "samma-nyckel-pa-alla-sprak"
---

Brödtexten i markdown.

![Vad bilden visar](/bilder/exempel-2.jpg)
*Foto: Namn / Unsplash*
```

Bildregler: minst 1 bild per artikel (bygget stoppar annars). Produktnyhet gärna 2 (huvudbild + produktbild i brödtexten). Reportage minst 4 (huvudbild + 3 i brödtexten). Gratisfoton från Unsplash eller Pexels, eller pressbilder vi har rätt att använda. Bildtexten är bara "Foto: Namn / Unsplash".

En push till `main` publicerar automatiskt via Vercel. `draft: true` döljer en artikel.

## Tyska versionen

1. Fyll i tyska artiklar i `src/content/articles/de/` med samma `translationKey` som den svenska.
2. Lägg till `'de'` i `liveLangs` i `src/i18n/config.ts`.
3. Sajten får då `/de`, tyska vinjettadresser (`/de/neuheiten`) och hreflang-länkar mellan språken.
4. Vill man senare ha egen domän för tyskan kan Vercel peka den mot `/de`.

## Kvar att göra

- Ta bort exempelartiklarna (`example: true`) före lansering.
- Mest lästa: koppla in riktig statistik (t.ex. Plausible eller Vercel Analytics) i stället för fältet `views`.
- Formuläret: bilduppladdning (Vercel Blob), e-postverifiering, spamskydd (Turnstile), AI-bedömning och utkastlista.
- AdSense: fyll i `adsenseClient` och `adSlots` i `src/site.config.ts`, plus samtyckesruta (CMP) för cookies.
- Ansvarig utgivare och utgivningsbevis.

Se `DEPLOY.md` för Vercel och DNS.
