# Reportage – arbetsflöde

Vinjetten **Reportage** (`/reportage`) är för längre texter som bygger på egna intervjuer. Här lägger ägaren tid: intervjun görs av en människa, Claude skriver utkastet i en projekttråd (inte via API-krediten) och ägaren finslipar och godkänner.

## 1. Före intervjun
- Berätta att intervjun ska publiceras på camperland.se och få ett ja till namn, ålder, ort och bilder. Spela in bara med samtycke.
- Barn på bild: målsmans ja.
- Erbjud gärna citatkoll (personen får läsa sina citat, inte hela texten).
- Ta bilder själv eller få dem av personen. Notera vem som tagit varje bild. Sikta på minst fyra användbara bilder (se Bildkrav).

## 2. Lämna materialet
Lägg allt i projektmappen `reportage/<ååmmdd-kortnamn>/` (den är privat), eller ladda upp i tråden:

| Fil | Innehåll |
|---|---|
| `transkribering.txt` (eller .docx) | Hela intervjun, gärna med talare markerade |
| `bilder/` | Minst 4 bilder i full upplösning: en liggande toppbild och tre till brödtexten |
| `anteckningar.txt` | Namn, ålder, ort, husbil/modell, fotograf, samtycke ja/nej, citatkoll ja/nej, vinkel du vill ha, egna iakttagelser (miljö, väder, dofter, detaljer) |

**Transkriberingar och råmaterial läggs aldrig i git-repot**, som är publikt. De ligger kvar i projektmappen och raderas sex månader efter publicering.

## 3. Be om utkast
Skriv i en tråd: *"skriv reportage 261219-kortnamn"*. Claude
1. läser transkribering och anteckningar,
2. föreslår tre rubriker och en vinkel,
3. skriver `src/content/articles/sv/<slug>.md` med `section: "reportage"` och `draft: true`,
4. väljer minst 4 bilder (se Bildkrav) och skalar dem till 1600 px bredd (jpg, kvalitet 82) i `public/bilder/reportage/<slug>/`,
5. kör `npm run build` och öppnar en PR,
6. listar allt som behöver kollas (markerat `[KOLLA]` i texten).

Ägaren kommenterar i tråden eller ändrar direkt i PR:en. När ägaren skriver *"publicera"* tas `draft: true` bort och PR:en slås ihop.

## 4. Skrivregler för Claude
- **Citat ordagrant ur transkriberingen.** Talspråk får putsas (ta bort "liksom", omstarter) men aldrig ändra innebörd. Inga påhittade citat.
- **Inga påhittade scener eller detaljer.** Miljöbeskrivningar bara från ägarens anteckningar eller det som sägs i intervjun.
- Fakta som inte kommer från intervjun (priser, regler, modelldata) kräver källa. Annars `[KOLLA]`.
- 700–1 400 ord. Struktur: scenisk inledning, vad reportaget handlar om (inom tre stycken), 3–4 avsnitt med mellanrubriker, 2–3 lyfta citat, faktaruta, slut med ett citat eller en blick framåt.
- Rubrik enligt sajtens stil (kort, laddad, tankstreck eller kolon, gärna en siffra). Ingress två meningar.
- Inga leverantörsnamn (AI-tjänster, verktyg) i texten.
- Byline: reportage signeras `author: "Nicholas Christiansen"` (ägarens beslut 2026-12-19). Allt annat på sajten är "Camperlands redaktion" (standardvärdet).

## 5. Bildkrav (ägarens beslut 2026-12-19)
Varje reportage har **minst 4 bilder**: 1 huvudbild (`image`) och minst 3 bilder i brödtexten (`<figure>`), utspridda så att det kommer en bild ungefär var tredje stycke.

1. **Egna bilder först.** Bilder från intervjun eller från intervjupersonen (med fotograf och samtycke) används alltid i första hand. Huvudbilden ska om möjligt visa personen.
2. **Fyll på från Unsplash eller Pexels** när egna bilder saknas, men bara med miljöbilder (en väg, ett landskap, en ställplats, en detalj) som inte låtsas visa personen eller platsen i reportaget. Bildtexten får inte påstå att bilden är från intervjun.
3. Kontrollera licensen på bildsidan och spara länken. Byline: `Foto: Namn / Unsplash` eller `Foto: Namn / Pexels`.
4. Ingen bild får visa igenkännbara personer som inte är med i reportaget, eller tydliga varumärken som texten inte handlar om.
5. Utkastet räknar bilderna och listar under `[KOLLA]` om det saknas egna bilder eller om stockbilder fyllt ut.

## 6. Mall

```markdown
---
title: "Sålde villan – nu bor de i en husbil på 7 meter"
lead: "Två meningar som säger vem, vad och varför det är intressant."
date: "2026-12-19T07:00:00+01:00"
section: "reportage"
author: "Nicholas Christiansen"
image: "/bilder/reportage/<slug>/topp.jpg"
imageAlt: "Beskriv bilden"
imageCredit: "Fotografens namn"
draft: true
---

Scenisk inledning ...

> "Ett starkt citat som lyfts ut."

## Mellanrubrik

<figure><img src="/bilder/reportage/<slug>/2.jpg" alt="..." /><figcaption>Bildtext. Foto: Namn</figcaption></figure>

Text ...

<figure><img src="/bilder/reportage/<slug>/3.jpg" alt="..." /><figcaption>Bildtext. Foto: Namn</figcaption></figure>

## Mellanrubrik

Text ...

<figure><img src="/bilder/reportage/<slug>/4.jpg" alt="..." /><figcaption>Miljöbild. Foto: Namn / Unsplash</figcaption></figure>

<aside class="fakta"><h3>Fakta</h3><ul><li>Namn: ...</li><li>Husbil: ...</li></ul></aside>
```

Citat (`>`), bilder i texten (`<figure>`) och faktarutan (`<aside class="fakta">`) får egen formgivning på reportagesidor (`src/styles/reportage.css`). Vinjettsidan visar reportagen som stora bildkort.
