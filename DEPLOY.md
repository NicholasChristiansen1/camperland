# Deploy till Vercel och koppla camperland.se

## 1. Skapa projektet på Vercel (en gång)

1. Logga in på https://vercel.com med ditt GitHub-konto.
2. **Add New → Project**, välj repot `camperland`, klicka **Import**.
3. Vercel känner igen Astro. Låt inställningarna vara (Build: `npm run build`, Output: `dist`). Klicka **Deploy**.
4. Efter en minut finns sajten på en adress som `camperland-xxxx.vercel.app`.

Därefter publicerar varje push till `main` automatiskt. Varje branch/PR får en egen förhandsadress.

## 2. Lägg till domänen i Vercel

Projektet → **Settings → Domains** → lägg till `camperland.se` och `www.camperland.se` (välj att www omdirigeras till camperland.se).
Vercel visar då exakt vilka DNS-poster som ska in. Använd de värdena, de kan skilja sig mellan projekt.

## 3. DNS hos One.com

One.com kontrollpanel → **DNS-inställningar** för camperland.se. Ta bort befintliga A-poster för `@` och `www` som pekar på One.com:s webbhotell, och lägg till:

| Typ | Värdnamn | Värde (exempel, ta det Vercel visar) |
|---|---|---|
| A | @ (tomt) | `216.198.79.1` |
| A | @ (tomt) | `64.29.17.1` |
| CNAME | www | `0e6e2fd9c048e73f.vercel-dns-017.com` |

Värdena ovan är de Vercel angav för projektet camperland den 18 december 2026. Projektet och domänerna är redan skapade i Vercel (via CLI).

Rör inte MX-posterna, de styr e-posten (press@, tips@ osv.).
Det tar oftast 10 minuter till några timmar innan Vercel visar **Valid Configuration** och har skapat SSL-certifikat.

## 4. Miljövariabler för formuläret (när det ska i drift)

Vercel → Settings → Environment Variables:

| Namn | Värde |
|---|---|
| `RESEND_API_KEY` | API-nyckel från resend.com (domänen mail.camperland.se, region EU, skapad 18 dec 2026) |
| `SUBMISSIONS_TO` | adressen inskicken ska mejlas till, t.ex. redaktion@camperland.se |
| `SUBMISSIONS_FROM` | frivillig, standard `camperland.se <inskick@mail.camperland.se>` |

Utan dessa svarar formuläret att det inte är i drift och hänvisar till press@.
