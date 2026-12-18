// Inställningar för hela sajten. Ändra här, inte i komponenterna.
export const site = {
  name: 'camperland',
  domain: 'camperland.se',
  publisher: 'Fylls i när utgivningsbevis finns',
  emails: {
    press: 'press@camperland.se',
    tips: 'tips@camperland.se',
    redaktion: 'redaktion@camperland.se',
    annons: 'annons@camperland.se',
    info: 'info@camperland.se',
  },
  facebook: '', // t.ex. https://www.facebook.com/camperland.se
  // Google AdSense: sätt t.ex. 'ca-pub-1234567890123456'. Tom sträng = grå platshållare visas.
  adsenseClient: '',
  // Slot-id per annonsplats från AdSense, fylls i när annonserna är skapade där.
  adSlots: { top: '', sidebar: '', feed: '', article: '' } as Record<string, string>,
};
