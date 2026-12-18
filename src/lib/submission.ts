// Regler för inskick (avsnitt 7 i planen). Delas av formuläret och servern.
export const categories = ['Produktnytt', 'Tillbehör', 'Ny modell', 'Branschnytt', 'Återkallelse', 'Event', 'Ställplats/camping'] as const;
export const languagesIn = ['Svenska', 'Engelska', 'Tyska'] as const;
export const freeMailDomains = ['gmail.com', 'googlemail.com', 'hotmail.com', 'hotmail.se', 'outlook.com', 'outlook.se', 'live.com', 'live.se', 'msn.com', 'yahoo.com', 'yahoo.se', 'icloud.com', 'me.com', 'aol.com', 'gmx.de', 'gmx.net', 'web.de', 'proton.me', 'protonmail.com'];
export const limits = { headlineMax: 120, bodyMin: 800, imagesMin: 1, imagesMax: 10, imageMinWidth: 1600, imageMaxBytes: 15 * 1024 * 1024 };
export const terms = [
  'Jag har rätt att skicka materialet och bilderna, och de får publiceras redaktionellt utan kostnad på camperland.se, i våra sociala kanaler och i framtida språkversioner av sajten.',
  'camperland.se får redigera, korta, översätta och skriva om texten, med hjälp av AI.',
  'Inskick garanterar inte publicering, och redaktionen bestämmer själv vinkel och rubrik.',
  'Ofullständiga inskick, särskilt utan bilder, hanteras inte.',
  'Betalt eller sponsrat innehåll skickas via redaktion@camperland.se och märks som annons.',
  'Jag har läst integritetspolicyn och godkänner att kontaktuppgifterna sparas för redaktionell kontakt.',
];
