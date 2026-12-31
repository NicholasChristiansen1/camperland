// Priser och regler bakom vägavgiftsräknaren. Testas av scripts/testa-rakna.mjs.
// SE ÖVER VARJE ÅR (senast vid nyår): byt priser, kurser, KONTROLLERAD och PRISAR tillsammans.
export const PRISAR = 2027;
export const KONTROLLERAD = '30 december 2026';

/** Riksbankens kurser den 29 december 2026, kronor per enhet. */
export const KURS = { EUR: 11.238, DKK: 1.5033, CHF: 12.1597, NOK: 1.0559, SEK: 1 };
type Valuta = keyof typeof KURS;

export const KALLA = {
  oresund: 'https://www.oresundsbron.com/da/priser',
  storabalt: 'https://storebaelt.dk/en/prices-and-discounts/motorhome/',
  storabaltAlla: 'https://storebaelt.dk/media/nlkc1nso/private-customers_detailed-prices-2027_english-1.pdf',
  tyskland: 'https://www.adac.de/news/wohnmobil-lkw-maut-ab-3-5-tonnen/',
  vinjettAt: 'https://www.adac.de/reise_freizeit/maut/oesterreich',
  strackaAt: 'https://www.ots.at/presseaussendung/OTS_20261228_OTS0060/asfinag-anpassung-einiger-tarife-fuer-fahrzeuge-bis-35-tonnen-gesamtgewicht-auf-den-streckenmaut-abschnitten-ab-1-jaenner-2027',
  goKm: 'https://www.go-maut.at/media/aocduzps/go-maut-tarife-2027_de.pdf',
  goStracka: 'https://www.go-maut.at/media/o0ilnc4q/go-maut-tarife-2027_streckenmaut_de.pdf',
  goBox: 'https://www.go-maut.at/en/our-go-toll-system/go-toll-in-3-steps/go-toll-for-heavy-motorhomes',
  vinjettCh: 'https://www.bazg.admin.ch/en/faq-vignette-and-e-vignette-purchase',
  tungCh: 'https://www.adac.de/fahrzeugwelt/maut-vignette/schweiz/schwerverkehrsabgabe/',
  norge: 'https://www.autopass.no/en/user/rates-and-discounts/',
};

export type Vag = 'brenner' | 'tauern' | 'karawanken' | 'annan';
export type Avgas = 'VI' | 'V' | 'IV' | 'III';
/** genom = kör bara igenom på en dag, annars antal dagar från första till sista dagen i landet. */
export type Vistelse = 'genom' | number;

export interface Resa {
  ekipage: 'husbil' | 'husvagn'; // husvagn = bil på högst 3,5 ton och 6 m, med husvagn, högst 15 m totalt
  tung: boolean;                 // husbil över 3 500 kg
  lang: boolean;                 // husbil 6–10 m
  turOchRetur: boolean;
  broavtal: boolean;
  oresund: boolean; storabalt: boolean; tyskland: boolean; norge: boolean;
  osterrike?: { vag: Vag; vistelse: Vistelse; axlar: 2 | 3; avgas: Avgas; km?: number };
  schweiz?: { vistelse: Vistelse };
}
export interface Post { land: string; vad: string; kr: number; original?: string; kalla: string; tips?: string }

const sv = (n: number) => n.toLocaleString('sv-SE', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
const namn: Record<Valuta, string> = { EUR: 'euro', DKK: 'danska kronor', CHF: 'franc', NOK: 'norska kronor', SEK: 'kronor' };
const post = (land: string, vad: string, belopp: number, v: Valuta, kalla: string, tips?: string): Post =>
  ({ land, vad, kr: belopp * KURS[v], original: v === 'SEK' ? undefined : `${sv(belopp)} ${namn[v]}`, kalla, tips });

/** Billigaste österrikiska vinjetten för antalet dagar, i euro. */
export function vinjettAt(dagar: number) {
  const tio = Math.ceil(dagar / 10);
  const val = [
    { pris: 9.8 * dagar, vad: dagar === 1 ? 'Vinjett för en dag' : `${dagar} endagsvinjetter`, max: Infinity },
    { pris: 13 * tio, vad: tio === 1 ? 'Vinjett för tio dagar' : `${tio} vinjetter för tio dagar`, max: Infinity },
    { pris: 32.6, vad: 'Vinjett för två månader', max: 59 },
    { pris: 108.9, vad: 'Vinjett för ett år', max: Infinity },
  ].filter((o) => dagar <= o.max);
  return val.reduce((a, b) => (b.pris < a.pris ? b : a));
}

/** Schweiz tunga avgift i franc: 3,25 per dag, minst 25 och högst 58,50 per 30 dagar, sedan per månad, högst 650 per år. */
export function tungSchweiz(dagar: number) {
  if (dagar <= 30) return Math.min(58.5, Math.max(25, 3.25 * dagar));
  return Math.min(650, 58.5 * Math.ceil(dagar / 30));
}

// Österrike över 3,5 ton: euro utan moms, CO2-klass 1 (alla vanliga husbilar), [2 axlar, 3 axlar].
const MOMS = 1.2;
const PER_KM: Record<Avgas, [number, number]> = { VI: [0.2872, 0.3992], V: [0.3022, 0.4222], IV: [0.3212, 0.4432], III: [0.3372, 0.4672] };
const A12: typeof PER_KM = { VI: [25.87, 36.02], V: [27, 37.77], IV: [28.43, 39.33], III: [29.65, 41.15] };  // Kufstein–Innsbruck
const A13: typeof PER_KM = { VI: [28.61, 39.97], V: [29.14, 40.77], IV: [29.84, 41.53], III: [30.44, 42.4] }; // Innsbruck–Brenner
const A10: typeof PER_KM = { VI: [24.76, 34.52], V: [25.46, 35.6], IV: [26.34, 36.57], III: [27.09, 37.7] };  // Flachau–Rennweg
const A11: typeof PER_KM = { VI: [10.36, 14.48], V: [10.51, 14.7], IV: [10.69, 14.91], III: [10.85, 15.14] }; // Karawankentunneln, bara söderut
const A10_OVRIGT = 146; // A 10 är cirka 193 km, varav 47 km har eget pris
const A11_OVRIGT = 11;  // A 11 är cirka 21 km, varav 10 km har eget pris

/** GO-Box-kostnad i euro inklusive moms för en färd. */
export function goMaut(vag: Vag, axlar: 2 | 3, avgas: Avgas, km = 0, soderut = true) {
  const i = axlar - 2, p = PER_KM[avgas][i];
  const netto = vag === 'brenner' ? A12[avgas][i] + A13[avgas][i]
    : vag === 'annan' ? km * p
    : A10[avgas][i] + A10_OVRIGT * p + (vag === 'karawanken' ? A11_OVRIGT * p + (soderut ? A11[avgas][i] : 0) : 0);
  return netto * MOMS;
}

const VAGNAMN = { brenner: 'Brenner', tauern: 'Tauern till Villach', karawanken: 'Tauern och Karawankentunneln', annan: 'annan väg' };

/** Alla poster för resan. Norge räknas inte, eftersom priset beror på vägen. */
export function vagavgifter(r: Resa): Post[] {
  const ut: Post[] = [];
  const n = r.turOchRetur ? 2 : 1;
  const ggr = n === 2 ? ', två gånger' : '';
  const tung = r.ekipage === 'husbil' && r.tung;
  const stor = r.ekipage === 'husvagn' || r.lang; // samma prisklass på Öresundsbron

  if (r.oresund) {
    const pris = stor ? (r.broavtal ? 550 : 1410) : (r.broavtal ? 275 : 705);
    ut.push(post('Öresundsbron', `Broavgift${ggr}`, pris * n, 'SEK', KALLA.oresund));
    if (r.broavtal) ut.push(post('Öresundsbron', 'Avtalet ØresundGO, ett år', 560, 'SEK', KALLA.oresund));
  }
  if (r.storabalt) {
    const pris = r.ekipage === 'husvagn' ? (r.broavtal ? 320 : 367)
      : !r.lang ? (r.broavtal ? 209 : 240)
      : r.broavtal ? (tung ? 624 : 320) : 657;
    ut.push(post('Stora Bält', `Broavgift${ggr}`, pris * n, 'DKK', r.ekipage === 'husvagn' ? KALLA.storabaltAlla : KALLA.storabalt,
      r.broavtal && r.lang && !tung && r.ekipage === 'husbil' ? 'Priset kräver brons särskilda husbilsavtal. Ordna det några dagar före resan.' : undefined));
  }
  if (r.tyskland) ut.push({ land: 'Tyskland', vad: 'Ingen avgift på motorvägen', kr: 0, kalla: KALLA.tyskland,
    tips: tung ? 'Gäller husbil med fast inredning som bara används privat, inte för gods.' : undefined });

  if (r.osterrike) {
    const { vag, vistelse, axlar, avgas, km } = r.osterrike;
    if (tung) {
      const hit = goMaut(vag, axlar, avgas, km, true), hem = n === 2 ? goMaut(vag, axlar, avgas, km, false) : 0;
      ut.push(post('Österrike', `Kilometeravgift, ${VAGNAMN[vag]}${ggr}`, hit + hem, 'EUR', vag === 'annan' ? KALLA.goKm : KALLA.goStracka,
        vag === 'karawanken' && n === 2 ? 'Norrut tar Slovenien betalt för tunneln. Det ingår inte här.' : undefined));
      ut.push(post('Österrike', 'Startavgift för GO-Box', 12, 'EUR', KALLA.goBox));
    } else {
      const v = vistelse === 'genom' ? { pris: 9.8 * n, vad: n === 2 ? 'Två endagsvinjetter' : 'Vinjett för en dag' } : vinjettAt(vistelse);
      ut.push(post('Österrike', v.vad, v.pris, 'EUR', KALLA.vinjettAt,
        /månader|år$/.test(v.vad) ? 'Köpt på nätet gäller den först efter 18 dagar.'
          : vistelse === 'genom' && n === 2 ? 'Är du på väg hem inom tio dagar räcker en tiodagarsvinjett, 13 euro.' : undefined));
      if (vag === 'brenner') ut.push(post('Österrike', `Brenner, extra avgift${ggr}`, 13 * n, 'EUR', KALLA.strackaAt));
      if (vag === 'tauern' || vag === 'karawanken') ut.push(post('Österrike', `Tauerntunneln, extra avgift${ggr}`, 15.5 * n, 'EUR', KALLA.strackaAt));
      if (vag === 'karawanken') ut.push(post('Österrike', 'Karawankentunneln söderut', 9.3, 'EUR', KALLA.strackaAt,
        n === 2 ? 'Norrut tar Slovenien betalt för tunneln. Det ingår inte här.' : undefined));
    }
  }
  if (r.schweiz) {
    const { vistelse } = r.schweiz;
    if (tung) ut.push(post('Schweiz', 'Avgift för tunga fordon', vistelse === 'genom' ? 25 * n : tungSchweiz(vistelse), 'CHF', KALLA.tungCh,
      'Du betalar för varje dag i landet, även när husbilen står stilla.'));
    else ut.push(post('Schweiz', r.ekipage === 'husvagn' ? 'Årsvinjett för bilen och en för husvagnen' : 'Årsvinjett', r.ekipage === 'husvagn' ? 80 : 40, 'CHF', KALLA.vinjettCh));
  }
  return ut;
}

export const summa = (p: Post[]) => p.reduce((a, b) => a + b.kr, 0);
