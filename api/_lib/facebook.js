// Facebook-sidan: koppling (sidtoken) och automatisk delning av nya artiklar via Meta Graph API.
// Kräver FB_APP_ID och FB_APP_SECRET i Vercel. Sidtoken hämtas när ägaren loggar in via /api/facebook?koppla=1
// och sparas privat i Blob. Inläggstexten skrivs av den billigaste AI-modellen inom dagstaket, annars ingressen.
import { createHmac } from 'node:crypto';
import { put, get } from '@vercel/blob';
import { safeEqual, SITE } from './common.js';
import { EGNA_INLAGG } from './egna-inlagg.js';
import { ask, textOf, spentToday, addSpend, DAGSBUDGET } from './claude.js';

export const GRAPH = `https://graph.facebook.com/${process.env.FB_GRAPH_VERSION ?? 'v24.0'}`;
export const PAGE_ID = process.env.FB_PAGE_ID ?? '1569302482925750' // Graph-id för Camperland.se (inte profil-id:t 61597882286081 i adressfältet);
export const SCOPES = ['pages_show_list', 'pages_read_engagement', 'pages_manage_posts'];
export const REDIRECT = `${SITE}/api/facebook`;
const MAX_PER_RUN = Number(process.env.FB_MAX_PER_KORNING ?? 2);
// Artiklar som ägaren redan delat för hand. Den automatiska delningen hoppar över dem.
const MANUELLT_DELADE = [
  'https://camperland.se/nyheter/valkommen-till-camperland',
  'https://camperland.se/kopguider/renault-trafic-campervan',
  'https://camperland.se/resor/vagavgifter-europa-husbil', // testas först i gruppen iHusbil (2026-12-30)
  'https://camperland.se/resor/ihusbils-basta-stopp-2026', // Nicho tipsar själv i gruppen iHusbil
  'https://camperland.se/kopguider/burstner-b66-c600-c640-c644', // Nicho delar själv (2026-12-29)
  // Publiceras men delas inte, så att de inte konkurrerar med dagens viktigaste artiklar (30 dec–1 jan).
  'https://camperland.se/lagar-och-regler/dansk-vagavgift-2027-husbil',
  'https://camperland.se/resor/norge-e39-halverad-vagtull-2027',
  'https://camperland.se/resor/norge-turistskatt-2027-husbil',
  'https://camperland.se/lagar-och-regler/hastighet-tung-husbil-europa',
  // Publiceras men delas inte: högst tre delningar den 3 januari.
  'https://camperland.se/nyborjarskolan/barn-i-husbilen',
  'https://camperland.se/nyborjarskolan/bo-i-husbil-aret-runt',
  // 1 januari: kommunens ställplatser delas i stället.
  'https://camperland.se/lagar-och-regler/vinterdack-husbil',
  // 2 januari: Adria-återkallelsen, vikterna och 10 ampere delas i stället.
  'https://camperland.se/nyheter/carthago-malibu-thor-hymer-kop',
  'https://camperland.se/nyheter/fendt-next-380-latt-husvagn',
  'https://camperland.se/lagar-och-regler/overlast-husbil-boter',
  // 4 januari: högst tre delningar.
  'https://camperland.se/resor/husbil-i-norge',
  'https://camperland.se/kopguider/vad-kostar-husbilen-per-natt',
  // 5 januari: högst tre delningar.
  'https://camperland.se/nyborjarskolan/hund-i-husbilen',
  'https://camperland.se/resor/tyskland-pristak-diesel-2027',
  'https://camperland.se/kopguider/kopa-husbil-i-tyskland',
  // 6 januari: högst tre delningar.
  'https://camperland.se/resor/gasol-utomlands',
  'https://camperland.se/lagar-och-regler/miljozoner-husbil-europa',
  // 7 januari: högst tre delningar.
  'https://camperland.se/resor/farja-med-husbil',
  // 8 januari: högst tre delningar.
  'https://camperland.se/kopguider/salja-husbilen-tryggt',
  // 9 januari: högst tre delningar.
  'https://camperland.se/kopguider/forsakra-husbilen',
  // 10 januari: högst tre delningar.
  'https://camperland.se/teknik/internet-i-husbilen',
  // 11 januari: högst tre delningar.
  'https://camperland.se/nyborjarskolan/laga-mat-i-husbilen',
  // 12 januari: högst tre delningar.
  'https://camperland.se/nyborjarskolan/backa-med-husvagn',
  // 13 januari: högst tre delningar.
  'https://camperland.se/gor-det-sjalv/byta-till-led',
  // 14 januari: högst tre delningar.
  'https://camperland.se/resor/hitta-stallplats',
  // 15 januari: högst tre delningar.
  'https://camperland.se/nyborjarskolan/kontroll-fore-avfard',
  // 16 januari: högst tre delningar.
  'https://camperland.se/gor-det-sjalv/tata-takluckan',
  // 17 januari: högst tre delningar.
  'https://camperland.se/lagar-och-regler/husbil-parkerad-pa-gatan',
  // 18 januari: högst tre delningar.
  'https://camperland.se/teknik/gasol-eller-dieselvarme',
  'https://camperland.se/nyborjarskolan/husvagnens-bokstaver',
  // 19 januari: högst tre delningar.
  'https://camperland.se/kopguider/hobby-husvagn-begagnad-pris',
];

// Färdiga texter som används i stället för AI-texten (godkända av ägaren).
const FASTA_TEXTER = {
  'https://camperland.se/nyborjarskolan/nivellera-husbilen': `Glider kaffekoppen över bordet i husbilen? ☕

Då står du snett, och det kan störa mer än nattsömnen. En kyl som kan gå på gasol behöver stå någorlunda plant för att kyla.

Så här löser du det på några minuter:

1⃣ Lägg ett vattenpass på golvet, eller använd en app i mobilen.
2⃣ Lägg kilar vid hjulen på den låga sidan.
3⃣ Kör upp långsamt, med någon utanför som säger stopp.
4⃣ Lägg i en växel (eller P) och dra åt parkeringsbromsen.

Och kom ihåg: stödbenen är ingen domkraft. Kilar först, stödben sist.

Hela guiden, med tips för gräs och is:
https://camperland.se/nyborjarskolan/nivellera-husbilen

Hur gör du: kilar varje gång, eller sover du hellre lite snett? 😄`,
  'https://camperland.se/nyheter/vw-id-california-cruise-pris': `Volkswagens första California på el går att beställa i Sverige. 628 200 kronor. Säng, bord och stolar ingår, men inget kök.

Skulle du klara semestern utan spis i bilen?`,
  'https://camperland.se/lagar-och-regler/hur-manga-far-aka-i-husbilen': `Sex sovplatser betyder inte sex som får åka med. En passagerare för mycket kostar 500 kronor. Ett barn utan bälte kostar föraren 2 500.

Hur många bälten har er husbil, och hur många sängar?`,
  'https://camperland.se/kopguider/platis-med-langbaddar': `Långbäddar i plåtis låter perfekt. Men den ena sängen är nästan alltid kortare, ofta bara 1,80.

Vem fick den korta hos er?`,
  'https://camperland.se/kopguider/gammal-husbil-peugeot-j5': `Noll kronor i fordonsskatt och besiktning vartannat år. Gamla Peugeot J5, Citroën C25 och första Ducato har sina poänger. Men lys på de här fem ställena innan du köper.

Vem har kört en sådan längst? Hur många mil har den gått?`,
  'https://camperland.se/massor/husbilsmassor-2027-stockholm-elmia': `Stockholm 25–28 februari eller Elmia 8–12 september? Den ena är bäst för dig som vill köpa före sommaren, den andra om du vill sova på mässan.

Vilken åker du till 2027?`,
  'https://camperland.se/teknik/gasolkontroll-husbil-husvagn': `Besiktningen är godkänd. Men gasolen har ingen tittat på. Så är det för sex av tio husbilar och husvagnar, för kontrollen är frivillig.

När testades gasolen hos er senast?`,
  'https://camperland.se/statistik/husvagn-besiktning-brister': `Dunkar husvagnen till när du bromsar? Då kan det vara felet som oftast fastnar i besiktningen. Tre av tio husvagnar har brister.

Vad fick din anmärkning på senast?`,
  'https://camperland.se/kopguider/kabe-husbil-pris': `En Kabe Classic för 1 460 000 kronor. På B-körkort får du kryssa i tillval för 81 kilo. En Kabe som är 6 500 kronor billigare tar 505.

Vad väger tillvalen i din husbil?`,
  'https://camperland.se/teknik/kora-med-gasolen-pa': `Kör ni med gasolen på? En liten del i gasolskåpet avgör om det är okej. Leta efter bokstäverna CS.

Öppen eller stängd flaska på vägen, hur gör ni?`,
  'https://camperland.se/kopguider/knaus-husvagn-begagnad-pris': `En Knaus Südwind från 2022 för 219 000. En från 2019 för 289 000. Vi jämförde 26 begagnade Knaus till salu i Sverige.

Vad gav du för din, och vilket år är den?`,
  'https://camperland.se/kopguider/husbil-under-400-000': `73 husbilar till salu. Sju kostade mindre än 400 000 kronor. Den nyaste var från 2009.

Vad gav du för din första husbil, och vilket år var den?`,
  'https://camperland.se/teknik/gasolflaska-hur-lange-racker': `Samma gasolflaska räcker i två veckor i juli och i ett dygn i januari. Kylen drar knappt någonting. Värmen drar upp till 25 gånger mer.

Hur länge räcker en flaska hos er på vintern?`,
  'https://camperland.se/lagar-och-regler/elcyklar-pa-husbilen': `Ett vanligt cykelställ för plåtis tål 19 kilo per cykel. Många elcyklar väger mer än 20.

Hur får ni med er cyklarna: på bakdörren, på dragkroken eller inne i garaget?`,
  'https://camperland.se/statistik/kabe-vanligaste-husvagnen': `Nästan var tredje ny husvagn i Sverige är en Kabe. Adria är tvåa, Hobby trea.

Vilket märke har du, och skulle du köpa samma igen?`,
  'https://camperland.se/kopguider/husvagn-eller-husbil': `En husvagn från 2021 för 279 000. En plåtis från samma år för 829 000. Men husvagnen kräver en bil som orkar dra, och högst 80 på vägen.

Husvagn eller husbil, och varför?`,
  'https://camperland.se/nyborjarskolan/husvagnens-bokstaver': `UFE, WLU, KMFE. Det ser ut som om någon somnat på tangentbordet, men det är en ritning över husvagnen. K betyder barnsängar. W betyder badrum längst bak.

Vad står det på din?`,
  'https://camperland.se/statistik/camping-lan-gastnatter-2025': `3,3 miljoner nätter på camping i Västra Götaland på ett år. Men det är Blekinge som växer snabbast, och på Gotland minskade det.

Var i Sverige campar du helst?`,
  'https://camperland.se/kopguider/hobby-husvagn-begagnad-pris': `En Hobby från 2017 för 299 900. En från 2021 för 199 900. Storleken väger tyngre än året.

Vad gav du för din Hobby, och vilket år är den?`,
  'https://camperland.se/kopguider/adria-twin-begagnad-pris': `En sju år gammal Adria Twin för 849 000. En ny för 1,1 miljoner. Är det värt att köpa begagnat?

Har du en Twin: vad skulle du vilja ha vetat före köpet?`,
  'https://camperland.se/kopguider/begagnad-svensk-husvagn': `240 000 kronor. Cabby från 2013, Polar från 2012 eller Kabe från 2013?

Vilken hade du valt, och varför?`,
};
const MAX_AGE_H = 48; // äldre artiklar delas inte (t.ex. hela arkivet första gången)

const opts = { access: 'private', contentType: 'application/json', addRandomSuffix: false, allowOverwrite: true };
async function readJson(path) {
  const r = await get(path, { access: 'private', useCache: false }).catch(() => null);
  if (!r || r.statusCode !== 200) return null;
  return JSON.parse(await new Response(r.stream).text());
}
export const loadConnection = () => readJson('facebook/koppling.json');
export const saveConnection = (c) => put('facebook/koppling.json', JSON.stringify(c), opts);
const loadShared = async () => (await readJson('facebook/delade.json')) ?? {};
const saveShared = (s) => put('facebook/delade.json', JSON.stringify(s, null, 1), opts);

// state i inloggningen: tidsstämpel signerad med appens hemlighet, giltig i 15 minuter.
const hmac = (s) => createHmac('sha256', process.env.FB_APP_SECRET ?? '').update(s).digest('base64url');
// Valfritt: sökvägen till en artikel som ska delas direkt efter inloggningen (ägarens "dela nu").
export const makeState = (path = '') => {
  const t = String(Date.now()), p = Buffer.from(path).toString('base64url');
  return `${t}.${p}.${hmac(`${t}.${p}`)}`;
};
// Returnerar { path } om state är giltigt, annars null.
export function readState(state) {
  const [t, p, sig] = String(state ?? '').split('.');
  if (!process.env.FB_APP_SECRET || !t || sig === undefined || !safeEqual(hmac(`${t}.${p}`), sig)) return null;
  if (Date.now() - Number(t) > 15 * 60e3) return null;
  return { path: Buffer.from(p ?? '', 'base64url').toString() };
}

async function graph(method, path, params) {
  const url = new URL(`${GRAPH}${path}`);
  const init = { method };
  if (method === 'GET') for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  else init.body = new URLSearchParams(params);
  const res = await fetch(url, init);
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.error) {
    const e = new Error(data.error?.message ?? `Graph ${res.status}`);
    e.code = data.error?.code;
    throw e;
  }
  return data;
}

// Byter inloggningskoden mot en sidtoken som inte går ut (via en långlivad användartoken).
export async function connect(code) {
  const id = process.env.FB_APP_ID, secret = process.env.FB_APP_SECRET;
  const short = await graph('GET', '/oauth/access_token', { client_id: id, client_secret: secret, redirect_uri: REDIRECT, code });
  const long = await graph('GET', '/oauth/access_token', { grant_type: 'fb_exchange_token', client_id: id, client_secret: secret, fb_exchange_token: short.access_token });
  const pages = await graph('GET', '/me/accounts', { fields: 'id,name,access_token', limit: '100', access_token: long.access_token });
  const list = pages.data ?? [];
  // Sidan med rätt id, annars den enda sidan ägaren gav appen tillgång till.
  const page = list.find((p) => p.id === PAGE_ID) ?? (list.length === 1 ? list[0] : null);
  if (!page) return { ok: false, pages: (pages.data ?? []).map((p) => `${p.name} (${p.id})`) };
  await saveConnection({ pageId: page.id, pageName: page.name, token: page.access_token, connectedAt: new Date().toISOString() });
  return { ok: true, pageName: page.name, pageId: page.id };
}

// Text till inlägget. AI skriver en kort, slagkraftig text; når vi dagstaket eller går något fel blir det ingressen.
// Rubrik och bild visas av Facebooks länkförhandsvisning.
const FB_PROMPT = `Du skriver Facebook-inlägg för camperland.se, en svensk nyhetssajt om husbil, campervan och husvagn.
Skriv en kort text som får folk att klicka på länken till artikeln. Regler:
- 1–3 korta meningar, högst 220 tecken. Svenska, vardaglig och pigg ton, som en kunnig kompis.
- Lyft det mest intressanta: en siffra, ett pris, en regel eller ett konkret tips.
- Ungefär varannan gång: avsluta med en enkel fråga till läsarna (t.ex. "Har du testat?", "Vad tycker du?").
- Högst en emoji, och ofta ingen. Inga hashtaggar, ingen länk, inga versaler i hela ord.
- Upprepa inte rubriken ordagrant. Hitta aldrig på fakta som inte står i rubriken eller ingressen.
Svara bara med själva texten.`;
const fallback = (a) => (a.lead || a.title).trim();

export async function postText(a) {
  if (FASTA_TEXTER[a.url]) return { text: FASTA_TEXTER[a.url], ai: false };
  try {
    if ((await spentToday()) + 0.002 > DAGSBUDGET) return { text: fallback(a), ai: false };
    const meter = {};
    const r = await ask('facebook', { max_tokens: 300, system: FB_PROMPT, messages: [{ role: 'user', content: `Rubrik: ${a.title}\nIngress: ${a.lead ?? ''}\nVinjett: ${a.section ?? ''}` }] }, meter, { maxTurns: 1 });
    await addSpend(meter.usd);
    const t = textOf(r).trim().replace(/^["'”“]+|["'”“]+$/g, '').replace(/#\S+/g, '').trim();
    if (t.length < 20 || t.length > 400 || /https?:\/\//.test(t)) return { text: fallback(a), ai: false };
    return { text: t, ai: true };
  } catch (e) {
    console.error('fb-text', e);
    return { text: fallback(a), ai: false };
  }
}

async function liveArticles() {
  const res = await fetch(`${SITE}/artiklar.json`, { headers: { 'cache-control': 'no-cache' } });
  if (!res.ok) throw new Error(`artiklar.json ${res.status}`);
  return res.json();
}

// Delar en viss artikel direkt (ägaren har just loggat in). Hoppar över om den redan är delad.
export async function shareOne(path) {
  const conn = await loadConnection();
  const a = (await liveArticles()).find((x) => x.url && new URL(x.url).pathname === path);
  if (!a) return { error: 'Artikeln finns inte på sajten.' };
  const shared = await loadShared();
  if (shared[a.url]) return { already: true, title: a.title };
    const msg = await postText(a);
    const r = await graph('POST', `/${conn.pageId}/feed`, { message: msg.text, link: a.url, access_token: conn.token });
  shared[a.url] = { postId: r.id, at: new Date().toISOString(), manual: true, text: msg.text, ai: msg.ai };
  await saveShared(shared);
  return { postId: r.id, title: a.title };
}

// Antal följare på sidan, eller null om det inte går att hämta.
export async function followers(conn) {
  const r = await graph('GET', `/${conn.pageId}`, { fields: 'followers_count', access_token: conn.token }).catch(() => null);
  return r?.followers_count ?? null;
}

// Lägger ut egna bildinlägg vars tid passerat. Äldre än EGET_MAX_AGE_H hoppas över, så att inget kommer i klump.
const EGET_MAX_AGE_H = 14;
export const dueOwn = (now, shared) => EGNA_INLAGG.filter((p) => {
  const age = now.getTime() - new Date(p.at).getTime();
  return !shared[`eget:${p.id}`] && age >= 0 && age < EGET_MAX_AGE_H * 3600e3;
});
async function postOwn(conn, shared, now) {
  const done = [];
  for (const p of dueOwn(now, shared)) {
    try {
      const r = await graph('POST', `/${conn.pageId}/photos`, { url: `${SITE}${p.image}`, caption: p.text, access_token: conn.token });
      shared[`eget:${p.id}`] = { postId: r.post_id ?? r.id, at: now.toISOString() };
      await saveShared(shared);
      done.push({ eget: p.id, postId: r.post_id ?? r.id });
    } catch (e) {
      if (e.code === 190) throw e; // bruten koppling: ägaren mejlas
      console.error('fb-eget', p.id, e); // ett fel här ska inte stoppa artiklarna
    }
  }
  return done;
}

// Delar artiklar som syns på sajten men inte delats än. Äldsta först, högst MAX_PER_RUN per körning.
export async function shareNew(now = new Date()) {
  const conn = await loadConnection();
  if (!conn?.token) return { skipped: 'inte kopplad' };
  const shared = await loadShared();
  const fresh = (await liveArticles())
    .filter((a) => a.url && !shared[a.url] && !MANUELLT_DELADE.includes(a.url))
    .filter((a) => { const t = new Date(a.date).getTime(); return t <= now.getTime() && now.getTime() - t < MAX_AGE_H * 3600e3; })
    .sort((a, b) => new Date(a.date) - new Date(b.date))
    .slice(0, MAX_PER_RUN);
  const done = await postOwn(conn, shared, now);
  for (const a of fresh) {
    const msg = await postText(a);
    const r = await graph('POST', `/${conn.pageId}/feed`, { message: msg.text, link: a.url, access_token: conn.token });
    shared[a.url] = { postId: r.id, at: now.toISOString(), text: msg.text, ai: msg.ai };
    await saveShared(shared);
    done.push({ url: a.url, postId: r.id });
  }
  return { shared: done };
}
