// Redaktionens automatiska bevakning: hittar nya nyheter hos förstahandskällor, hämtar originaltexten
// och skickar den genom samma AI-granskare och kvalitetsregler som inskick via formuläret.
import { ask, textOf, jsonTail } from './claude.js';
import { SOKAMNEN } from './sokamnen.js';
import { put, get } from '@vercel/blob';

// Förstahandskällor som bevakas. Konkurrerande svenska husbilsmedier är inte källor (vi skriver aldrig om deras texter),
// de används bara i avstämningen (regel 13).
export const KALLOR = [
  { grupp: 'Branschorganisationer och statistik', namn: 'HRF (Husvagnsbranschens Riksförbund), CIVD (tysk husbilsbransch), European Caravan Federation, Caravan Club / Caravanclub of Sweden, KAMA Fritid', domaner: 'hrf.se, mynewsdesk.com/se/hrf, civd.de, presseportal.de/nr/civd, e-c-f.com, caravanclub.se' },
  { grupp: 'Myndigheter och regler', namn: 'Transportstyrelsen, Trafikverket, Naturvårdsverket, Konsumentverket, Skatteverket, Kraftfahrt-Bundesamt (återkallelser), Statens vegvesen, Färdtjänst/vägtullar i grannländer, EU-kommissionen (körkort, utsläpp)', domaner: 'transportstyrelsen.se, trafikverket.se, naturvardsverket.se, konsumentverket.se, skatteverket.se, kba.de, vegvesen.no, europa.eu' },
  { grupp: 'Återkallelser', namn: 'Transportstyrelsens återkallelser och tillverkarnas återkallelser av husbilar, husvagnar, chassin (Fiat Ducato, Ford Transit, Mercedes Sprinter, VW Crafter, Citroën Jumper, Peugeot Boxer, Renault Master, Iveco Daily) och gasol-, kyl- och värmeutrustning (Truma, Dometic, Thetford, Webasto, Alde)', domaner: 'transportstyrelsen.se, kba.de, rapex/safety gate (ec.europa.eu/safety-gate)' },
  { grupp: 'Tyska tillverkare', namn: 'Erwin Hymer Group (Hymer, Bürstner, Dethleffs, Carado, Sunlight, LMC, Eriba, Niesmann+Bischoff, Etrusco, Crosscamp), Knaus Tabbert (Knaus, Weinsberg, Tabbert, T@B, Morelo), Hobby, Fendt, Pössl/Globecar, Westfalia, Carthago, Malibu, Frankia, Concorde, Volkswagen Nutzfahrzeuge (California, Grand California), Mercedes-Benz Vans (Marco Polo)', domaner: 'presseportal.de, erwinhymergroup.com, knaustabbert.de, hobby-caravan.de, poessl-mobile.de, carthago.com, mercedes-benz.com, volkswagen-newsroom.com' },
  { grupp: 'Nordiska och övriga tillverkare', namn: 'Kabe, Polar, Solifer, Adria, Trigano (Benimar, Chausson, Challenger, Roller Team, Adria-ägd Sun Living), Rapido, Pilote, Laika, Elnagh, Bailey, Swift, Thor Industries, Winnebago, Dometic, Truma, Thule', domaner: 'kabe.se, adria-mobil.com, trigano.fr, thorindustries.com, dometic.com, truma.com, thule.com' },
  { grupp: 'Mässor och evenemang', namn: 'Elmia Husvagn Husbil (Jönköping), Caravan Salon Düsseldorf, CMT Stuttgart, Fritid/Allt för Sjön, Norsk Caravan Messe, Ferie for alle (Herning), Abenteuer & Allrad', domaner: 'elmia.se, caravan-salon.de, messe-stuttgart.de, messe-duesseldorf.de' },
  { grupp: 'Resekostnader, campingplatser och resmål', namn: 'Öresundsbron, Storebælt och Sund & Bælt (priser för husbil och husvagn), färjerederier, norska vägtullar och färjor (AutoPASS), Larmtjänst (stulna husbilar), Konkurrensverket (kommunala ställplatser), SCR Svensk Camping, Visit Sweden, ställplatser och camping i Norden, Tyskland, Frankrike, Italien, Spanien, Kroatien; nya regler för fricamping, miljözoner (Umweltzonen, Crit\'Air), vägtullar och färjor', domaner: 'oresundsbron.com, storebaelt.dk, via.ritzau.dk, autopass.no, larmtjanst.se, konkurrensverket.se, mynewsdesk.com/se/svenskcamping, visitsweden.com' },
];

const KONKURRENTER = ['alltomhusbilen.se', 'husvagnochcamping.se', 'campingsverige.se', 'vibilagare.se', 'dagensps.se', 'husbilsklubben.se', 'promobil.de', 'campingcar-magazine.fr'];

const tail = jsonTail;
const loop = async (steg, params, meter) => textOf(await ask(steg, params, meter));

const FIND_SYSTEM = `Du är nyhetsbevakare på camperland.se, en svensk gratis nyhetssajt om husbil, campervan och husvagn i samma stil som carup.se. Leta upp färska nyheter som svenska husbils-, campervan- och husvagnsägare bryr sig om: nya modeller och priser, återkallelser, nya regler och skatter, statistik, mässor, resmål och ställplatser, branschnyheter (konkurser, uppköp, fabriker), och nytt från tillbehörstillverkare.

Regler:
- Bara förstahandskällor: tillverkarens eller företagets eget pressmeddelande eller nyhetsrum, myndigheten, branschorganisationen eller arrangören. Hittar du en nyhet via ett medium, leta upp förstahandskällan och ange den adressen. Hittar du ingen förstahandskälla, ta inte med nyheten.
- Aldrig dessa sajter som källa: ${KONKURRENTER.join(', ')}.
- Bara nyheter publicerade inom den angivna perioden. Ange publiceringsdatum som du sett på sidan.
- Välj det som en vanlig husbilsägare skulle klicka på i sitt Facebook-flöde och skicka vidare till en vän. Starkast är sådant som ändrar vad läsaren får betala, får göra eller riskerar: höjda priser på broar, färjor och vägtullar, nya regler och skatter, körkort och vikt, återkallelser, stölder, konflikter om ställplatser, och nya modeller med ett pris som sticker ut. Svagast är branschinterna nyheter: personbyten, omsättning, samarbeten och nya återförsäljare.
- Sätt vikt så här: 3 = läsaren måste veta det här före nästa resa eller köp. 2 = många blir nyfikna, det finns en tydlig siffra, överraskning eller konflikt. 1 = mest intressant för branschen.
- Svenska läsare söker just nu mycket på: ${SOKAMNEN.join('; ')}. Står valet mellan två likvärdiga nyheter, ta den som rör ett av de ämnena. Sänk aldrig kraven på källa eller nyhetsvärde för det.
- Hellre färre och bättre: hoppa över rena reklamkampanjer, rabatter, jobbannonser och sådant som saknar koppling till Sverige eller Norden om det inte är riktigt stort.
- Svara med varje nyhet bara en gång, även om flera källor tar upp den.
- Prioritera det som påverkar svenska läsare direkt: nya regler, skatter och avgifter, återkallelser och säkerhetsfel, samt nya modeller och priser som gäller Sverige. Sätt vikt 3 på sådant. Kvartalsrapporter, investerarnyheter och personalnyheter får vikt 1, om de inte innebär något konkret för svenska köpare (till exempel nedlagd fabrik, konkurs eller uppköp av ett märke som säljs i Sverige).`;

// Hittar nya nyheter hos förstahandskällorna. En sökning per källgrupp, parallellt. dagar = hur långt bakåt.
async function findInGroup(k, { dagar, max, redanSett, meter }) {
  const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm' });
  const text = await loop('hitta', {
    system: FIND_SYSTEM,
    tools: [{ type: 'web_search_20260318', name: 'web_search', max_uses: 3, blocked_domains: KONKURRENTER }],
    messages: [{ role: 'user', content: `Dagens datum: ${today}. Leta efter nyheter publicerade de senaste ${dagar} dagarna inom området "${k.grupp}": ${k.namn} (t.ex. ${k.domaner}). Gör flera sökningar, på svenska, tyska och engelska, och titta i nyhetsrum och pressarkiv.\n\nDe här adresserna har vi redan, ta inte med dem:\n${redanSett.slice(-150).join('\n') || '(inga)'}\n\nAvsluta med enbart ett JSON-objekt i ett \`\`\`json-block: {"nyheter": [{"url": "förstahandskällans adress", "kalla": "organisationens eller företagets namn", "titel": "kort beskrivning på svenska", "publicerad": "ÅÅÅÅ-MM-DD", "varfor": "en mening: vad ändras för läsaren, gärna med siffran", "vikt": 1-3}]}. Högst ${max} nyheter. Hittar du inget, svara med en tom lista.` }],
  }, meter);
  let parsed = null, fel = '';
  try { parsed = tail(text); } catch (e) { fel = e.message; }
  // Spara hela svaret (även nyheter som sorteras bort senare) så att en tom bevakning går att förklara.
  (meter.raa ??= []).push({ grupp: k.grupp, fel, alla: parsed?.nyheter ?? null, svar: text.slice(-3000) });
  return (parsed?.nyheter ?? []).map((n) => ({ ...n, grupp: k.grupp }));
}

// Två källgrupper per körning, roterande per dag, så att kostnaden hålls nere men alla grupper täcks varannan–var fjärde dag.
export async function findCandidates({ dagar = 2, max = 15, redanSett = [], meter = {}, grupper = 1 } = {}) {
  const day = Math.floor(Date.now() / 864e5);
  const picks = Array.from({ length: Math.min(grupper, KALLOR.length) }, (_, i) => KALLOR[(day * grupper + i) % KALLOR.length]);
  const res = await Promise.all(picks.map((k) => findInGroup(k, { dagar, max, redanSett, meter }).catch((e) => { console.error('bevakning', k.grupp, e.message); (meter.raa ??= []).push({ grupp: k.grupp, fel: e.message }); return []; })));
  return res.flat()
    .filter((n) => /^https?:\/\//.test(n?.url) && !KONKURRENTER.some((d) => n.url.includes(d)) && (Number(n.vikt) || 2) >= 2)
    .sort((a, b) => (Number(b.vikt) || 1) - (Number(a.vikt) || 1))
    .slice(0, max);
}

const EXTRACT_SYSTEM = `Du hämtar källmaterial åt redaktionen på camperland.se. Öppna adressen med web_fetch och återge sidans nyhetsinnehåll så fullständigt och exakt som möjligt på originalspråket: alla sakuppgifter, siffror, priser, datum, modellnamn, namn och citat ordagrant med vem som sa dem. Ta inte med menyer, cookietexter eller annat runt omkring. Lägg inte till något som inte står på sidan. Om web_fetch inte kan öppna adressen: sök upp samma pressmeddelande med web_search (till exempel på företagets nyhetsrum, presseportal.de, businesswire.com, globenewswire.com, prnewswire.com eller mynewsdesk.com) och hämta det därifrån, och ange då den adressen i "url". Om du ändå inte hittar originaltexten, eller om sidan inte är en nyhet, säg det.

Avsluta med enbart ett JSON-objekt i ett \`\`\`json-block: {"ok": true|false, "url": "adressen du faktiskt hämtade texten från", "titel": "sidans rubrik", "kalla": "organisationens eller företagets namn", "publicerad": "ÅÅÅÅ-MM-DD eller tom sträng", "sprak": "sv|de|en|...", "text": "hela nyhetsinnehållet", "fel": "varför det inte gick, annars tom sträng"}`;

// Hämtar originaltexten från förstahandskällan.
export async function extractSource(url, meter = {}) {
  const text = await loop('hamta', {
    system: EXTRACT_SYSTEM,
    tools: [{ type: 'web_fetch_20260318', name: 'web_fetch', max_uses: 3 }, { type: 'web_search_20260318', name: 'web_search', max_uses: 2 }],
    messages: [{ role: 'user', content: `Hämta och återge: ${url}` }],
  }, meter);
  const out = tail(text);
  if (!out?.ok || !out.text?.trim()) throw new Error(out?.fel || 'kunde inte hämta källan');
  return out;
}

// Adresser som bevakningen redan tagit hand om, så att samma nyhet inte behandlas två gånger.
const SEEN = 'bevakning/sett.json';
export async function loadSeen() {
  const r = await get(SEEN, { access: 'private', useCache: false }).catch(() => null);
  if (!r || r.statusCode !== 200) return { urls: [], dagar: {} };
  return JSON.parse(await new Response(r.stream).text());
}
export async function saveSeen(s) {
  s.urls = s.urls.slice(-2000);
  await put(SEEN, JSON.stringify(s), { access: 'private', contentType: 'application/json', addRandomSuffix: false, allowOverwrite: true });
}
export const normUrl = (u) => String(u).trim().replace(/[#?].*$/, '').replace(/\/$/, '').replace(/^http:/, 'https:').replace('://www.', '://');
