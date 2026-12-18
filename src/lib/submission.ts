// Regler för inskick (avsnitt 7 i planen). Delas av formuläret och servern.
export const categories = ['Produktnytt', 'Tillbehör', 'Ny modell', 'Branschnytt', 'Återkallelse', 'Event', 'Ställplats/camping'] as const;
export const languagesIn = ['Svenska', 'Engelska', 'Tyska'] as const;
// Länder för företagets registrering. Svenskt organisationsnummer kontrolleras, övriga ID tas emot som de skrivs.
export const countries = ['Sverige', 'Norge', 'Danmark', 'Finland', 'Tyskland', 'Annat land'] as const;
export const companyIdHint: Record<string, string> = {
  Sverige: 'Organisationsnummer, t.ex. 556677-8899',
  Norge: 'Organisasjonsnummer, 9 siffror',
  Danmark: 'CVR-nummer, 8 siffror',
  Finland: 'FO-nummer (Y-tunnus), t.ex. 1234567-8',
  Tyskland: 'Handelsregisternummer eller USt-IdNr, t.ex. HRB 12345 / DE123456789',
  'Annat land': 'Registreringsnummer eller momsnummer (VAT)',
};
export const swedishOrgnr = /^\d{6}-?\d{4}$/;
export const freeMailDomains = ['gmail.com', 'googlemail.com', 'hotmail.com', 'hotmail.se', 'outlook.com', 'outlook.se', 'live.com', 'live.se', 'msn.com', 'yahoo.com', 'yahoo.se', 'icloud.com', 'me.com', 'aol.com', 'gmx.de', 'gmx.net', 'web.de', 'proton.me', 'protonmail.com'];
export const limits = { headlineMax: 120, imagesMin: 1, imagesMax: 10, imageMinWidth: 1600, imageMaxBytes: 15 * 1024 * 1024 };
export const terms = [
  'Jag har rätt att skicka materialet och bilderna, och de får publiceras redaktionellt utan kostnad på camperland.se, i våra sociala kanaler och i framtida språkversioner av sajten.',
  'camperland.se får redigera, korta, översätta och skriva om texten, med hjälp av AI.',
  'Inskick garanterar inte publicering, och redaktionen bestämmer själv vinkel och rubrik.',
  'Ofullständiga inskick, särskilt utan bilder, hanteras inte.',
  'Betalt eller sponsrat innehåll skickas via redaktion@camperland.se och märks som annons.',
  'Jag har läst sammanfattningen och integritetspolicyn och godkänner att mina uppgifter behandlas så som beskrivs där.',
];
