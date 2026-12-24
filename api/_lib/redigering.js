// Steget efter AI-granskaren: Jörgen skriver om, Åke kritiserar, Jörgen får en chans att rätta, och faktagranskningen körs igen.
// Ordning (ägarens beslut 2026-12-24): AI-granskaren → Jörgen → Åke → ägaren godkänner sist.
import { materialOf } from './ai.js';
import { aiReview, hardChecks, describe } from './kvalitet.js';
import { oppnaSession, loadKonfig, TAK } from './agenter.js';
import { spentToday, addSpend, DAGSBUDGET } from './claude.js';
import { normUrl } from './bevakning.js';

export const MAX_FORSOK = 2;
// Så mycket reserveras av dagens tak innan ett par startar: båda sessionernas tak och två omgångar faktagranskning.
export const RESERV_USD = (TAK.jorgen + TAK.ake + 1) / 100;

// Reserverar pengar innan agenterna startar, så att två artiklar samtidigt inte spräcker dagstaket. false = vänta till i morgon.
export async function reservera() {
  if ((await spentToday()) + RESERV_USD > DAGSBUDGET + 1e-9) return false;
  await addSpend(RESERV_USD);
  return true;
}

const norm = (s) => String(s ?? '').toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const lankar = (md) => [...String(md).matchAll(/\]\(\s*([^)\s]+)[^)]*\)|(https?:\/\/[^\s)\]>"]+)/g)].map((m) => m[1] ?? m[2]);

// Kod, inte AI: varje ny uppgift ska ha ett citat som finns på en sida Jörgen verkligen har öppnat.
export function kontrolleraKallor(sub, text, sidor) {
  const fel = [], godkanda = [];
  for (const f of Array.isArray(text.nya_fakta) ? text.nya_fakta : []) {
    const sida = sidor.filter((s) => normUrl(s.url) === normUrl(f?.url));
    const citat = norm(f?.citat);
    if (!sida.length) fel.push(`Uppgiften "${f?.pastaende}" hänvisar till en sida som inte har öppnats: ${f?.url}`);
    else if (citat.split(' ').length < 8 || !sida.some((s) => ` ${norm(s.text)} `.includes(` ${citat} `))) fel.push(`Citatet för "${f.pastaende}" är för kort eller finns inte ordagrant på ${f.url}`);
    else godkanda.push({ pastaende: String(f.pastaende), url: String(f.url), citat: String(f.citat) });
  }
  // Sidor Jörgen öppnat är riktiga adresser hos en godkänd källa och får länkas, även utan nytt faktum.
  const ok = new Set([sub.link, ...sidor.map((s) => s.url), ...godkanda.map((f) => f.url)].filter(Boolean).map(normUrl));
  for (const l of lankar(`${text.lead}\n${text.body}`)) if (!/^https:\/\//.test(l) || !ok.has(normUrl(l))) fel.push(`Länken ${l} är varken originalet eller en sida som har öppnats`);
  return { fel, godkanda };
}

async function kontrollera(sub, bas, text, sidor) {
  for (const k of ['title', 'lead', 'body']) if (typeof text?.[k] !== 'string' || !text[k].trim()) return { fel: [`Fältet ${k} saknas`], godkanda: [], utkast: null };
  const utkast = { ...bas, title: text.title.trim(), lead: text.lead.trim(), body: text.body.trim() };
  const { fel, godkanda } = kontrolleraKallor(sub, text, sidor);
  fel.push(...describe(hardChecks(sub, utkast).filter((f) => f.nr === 3)));
  // Den betalda granskningen körs bara när kodkontrollen är ren.
  if (!fel.length) fel.push(...describe(await aiReview(sub, utkast, godkanda)));
  return { fel, godkanda, utkast };
}

const artikel = (u) => `Rubrik: ${u.title}\nIngress: ${u.lead}\n\n${u.body}`;

// Kör hela steget. Ändrar inte sub utom sub.kostnad. Returnerar slutversionen och allt ägaren behöver se.
export async function redigera(sub, { model, tak = TAK, deadline = Date.now() + 270e3 } = {}) {
  const bas = sub.ai.utkast;
  const konfig = await loadKonfig();
  const meter = (sub.kostnad ??= {});
  const titel = `Inskick ${sub.id.slice(0, 8)}`;
  const jorgen = oppnaSession('jorgen', konfig, { model, takCent: tak.jorgen, deadline, titel });
  const ake = oppnaSession('ake', konfig, { takCent: tak.ake, deadline, titel });
  try {
    const now = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm' });
    const v1 = await jorgen.say(`Dagens datum: ${now}. Gör utkastet mer läsvärt. Utkastet och originalet står mellan taggarna.\n<utkast>\n${artikel(bas)}\n</utkast>\n<original>\n${materialOf(sub)}\n</original>`);
    // Åke läser bara det läsaren ser. Faktagranskningen går samtidigt.
    const [k1, kritik] = await Promise.all([
      kontrollera(sub, bas, v1, jorgen.oppnadeSidor()),
      ake.say(`Läs artikeln och säg vad du tycker.\n<artikel>\n${artikel({ ...bas, ...v1 })}\n</artikel>`),
    ]);
    const invandningar = (Array.isArray(kritik.invandningar) ? kritik.invandningar : []).slice(0, 3)
      .map((i, n) => ({ nr: n + 1, kommentar: String(i.kommentar ?? ''), problem: String(i.problem ?? ''), forslag: String(i.forslag ?? ''), allvar: Math.max(1, Math.min(3, Math.round(Number(i.allvar)) || 1)) }));

    let v2 = null, k2 = null, rattningsfel = null;
    if (k1.fel.length || invandningar.length) {
      try {
        v2 = await jorgen.say(`Rätta texten en gång till och skicka hela artikeln i samma JSON-form. nya_fakta ska innehålla alla nya uppgifter som finns kvar i texten. Du behöver inte hålla med läsaren, men svara på varje invändning i svar_till_ake. Går något inte att belägga: stryk det. Hitta aldrig på ett svar.\n` +
          (k1.fel.length ? `\n<fel_som_maste_rattas>\n${k1.fel.map((f) => '- ' + f).join('\n')}\n</fel_som_maste_rattas>\n` : '') +
          (invandningar.length ? `\n<lasarens_invandningar>\n${invandningar.map((i) => `${i.nr}. ${i.problem} Förslag: ${i.forslag}`).join('\n')}\n</lasarens_invandningar>` : ''));
        k2 = await kontrollera(sub, bas, v2, jorgen.oppnadeSidor());
      } catch (e) { rattningsfel = e.message; }
    }
    // Bästa version som klarat kontrollen vinner. Klarar ingen av dem gäller AI-granskarens utkast, som redan är godkänt.
    const [val, text, k] = k2 && !k2.fel.length ? ['rattad', v2, k2] : !k1.fel.length ? ['forsta', v1, k1] : ['original', null, null];
    const svar = val === 'rattad' && Array.isArray(v2.svar_till_ake) ? v2.svar_till_ake : [];
    return {
      klar: new Date().toISOString(), version: val,
      fore: { title: bas.title, lead: bas.lead, body: bas.body },
      utkast: k?.utkast ?? bas,
      nyaFakta: k?.godkanda ?? [],
      andringar: (Array.isArray(text?.andringar) ? text.andringar : []).slice(0, 4).map(String),
      ake: {
        betyg: Math.max(1, Math.min(5, Math.round(Number(kritik.betyg)) || 1)), omdome: String(kritik.omdome ?? ''),
        invandningar: invandningar.map((i) => ({ ...i, svar: String(svar.find((s) => Number(s?.nr) === i.nr)?.atgard ?? '') })),
      },
      underkant: val === 'rattad' ? [] : [...(k2?.fel ?? []), ...(val === 'original' ? k1.fel : []), ...(rattningsfel ? [rattningsfel] : [])],
    };
  } finally {
    for (const s of [jorgen, ake]) {
      const c = await s.kostnad().catch((e) => { console.error('agentkostnad', e.message); return null; });
      if (!c?.usd) continue;
      meter.usd = Math.round(((meter.usd ?? 0) + c.usd) * 10000) / 10000;
      (meter.steg ??= []).push(c);
    }
  }
}
