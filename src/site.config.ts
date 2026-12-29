// Inställningar för hela sajten. Ändra här, inte i komponenterna.
export const site = {
  // Bakgrunden bakom hela sajten: 'sommar', 'kvall' eller 'tecknad' (se landskap längst ner).
  landskap: 'tecknad' as 'sommar' | 'kvall' | 'tecknad',
  name: 'camperland',
  domain: 'camperland.se',
  // Ansvarig utgivare (kräver utgivningsbevis). Tom = visas inte; då visas "Drivs av" i stället.
  publisher: '', // Ingen ansvarig utgivare-rad (Nicho 2026-12-19)
  operator: 'Nicholas Christiansen',
  emails: {
    press: 'redaktion@camperland.se',
    tips: 'redaktion@camperland.se',
    redaktion: 'redaktion@camperland.se',
    annons: 'redaktion@camperland.se',
    info: 'redaktion@camperland.se',
  },
  // Personuppgiftsansvarig i integritetspolicyn. Tomma fält visas som "fylls i".
  controller: { name: 'Magnitude Communications SL', orgnr: '', address: '', country: 'Spanien' },
  // Bolaget bakom sajten (Om oss-sidan). Ansvarig utgivare står i publisher.
  company: { name: 'Magnitude Communications SL', orgnr: '', address: '', country: 'Spanien' },
  // Veckobrevet: sätt true när RESEND_NYHETSBREV_KEY ligger i Vercel. false = anmälan visas inte.
  newsletter: false,
  facebook: 'https://www.facebook.com/profile.php?id=61597882286081', // byt till facebook.com/<användarnamn> om sidan får ett
  // Google AdSense: sätt t.ex. 'ca-pub-1234567890123456'. Tom sträng = grå platshållare visas.
  adsenseClient: '',
  // Slot-id per annonsplats från AdSense, fylls i när annonserna är skapade där.
  adSlots: { top: '', sidebar: '', feed: '', article: '' } as Record<string, string>,
};

// Landskap i public/bakgrund/. Mobilen hämtar bara den lilla bilden, datorn bara den stora.
export const landskap = {
  sommar: { fil: 'sommar.webp', mobil: 'sommar-mobil.webp', farg: '#4a9bd0', hojd: '320px', foto: 'Anatoliy Gromov / Unsplash' },
  kvall: { fil: 'kvall.webp', mobil: 'kvall-mobil.webp', farg: '#8a5a2a', hojd: '320px', foto: 'Fredrik Posse / Unsplash' },
  tecknad: { fil: 'tecknad.svg', mobil: 'tecknad-mobil.svg', farg: '#8fcdf0', hojd: '240px', foto: '' },
};
