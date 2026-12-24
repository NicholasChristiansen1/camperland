// Avsändaren klickar här från bekräftelsemejlet. Inskicket sparas för gott, Claude bedömer det och redaktionen får ett mejl.
import { waitUntil } from '@vercel/functions';
import { html, esc, safeEqual, loadSubmission, saveSubmission, keepForever, listSubmissionIds, sendMail, randomToken, TO, SITE } from './_lib/common.js';
import { hardChecks, aiReview, crossCheck, describe, RULES, BEVAKNING, realDiff } from './_lib/kvalitet.js';
import { assess, MATRIS, MATRIS_MIN } from './_lib/ai.js';
import { addSpend } from './_lib/claude.js';
import { AGENTER_PA } from './_lib/agenter.js';
import { redigeringHtml, mdLankar } from './_lib/redigeringsvy.js';

export const config = { maxDuration: 300 };

export async function GET(request) {
  const url = new URL(request.url);
  const id = url.searchParams.get('id') ?? '';
  const t = url.searchParams.get('t') ?? '';
  const sub = await loadSubmission(id);
  if (!sub || !safeEqual(sub.token, t)) {
    return html(404, 'Länken fungerar inte', '<p>Inskicket finns inte längre eller länken är fel. Overifierade inskick raderas efter 7 dagar. <a href="/skicka-in">Skicka in igen</a>.</p>');
  }
  if (sub.status === 'unverified') {
    sub.status = 'verified';
    sub.verifiedAt = new Date().toISOString();
    await saveSubmission(sub);
    await keepForever(sub);
    waitUntil(processSubmission(sub));
  }
  return html(200, 'Tack, din e-post är bekräftad', `<p>Inskicket <strong>"${esc(sub.headline)}"</strong> har gått vidare till redaktionen. Du får ett mejl med länk om det blir en nyhet.</p><p><a href="/">Till camperland.se</a></p>`);
}

// Titlar att jämföra mot för dubblettkontrollen: publicerade artiklar och inskick de senaste 30 dagarna.
async function recentTitles(selfId) {
  const out = [];
  try {
    const r = await fetch(`${SITE}/artiklar.json`);
    if (r.ok && r.headers.get('content-type')?.includes('json')) out.push(...(await r.json()));
  } catch (e) { console.error('artiklar.json', e); }
  const since = Date.now() - 30 * 864e5;
  const ids = (await listSubmissionIds()).filter((x) => x.id !== selfId && new Date(x.uploadedAt).getTime() >= since).slice(0, 100);
  for (const { id } of ids) {
    const s = await loadSubmission(id).catch(() => null);
    // Bara inskick som gått vidare till ägaren räknas. Avslagna och underkända får prövas igen.
    if (!s || !['draft', 'vantar', 'redigeras', 'published'].includes(s.status)) continue;
    out.push({ title: s.ai?.utkast?.title ?? s.headline, date: s.createdAt }, { title: s.headline, date: s.createdAt });
  }
  return out;
}

async function check(sub, ai, others) {
  const fails = hardChecks(sub, ai.utkast, others);
  if (ai.score < MATRIS_MIN) fails.push({ nr: 12, why: `nyhetsstjärnan gav ${ai.score} av ${ai.scoreMax} poäng, minst ${MATRIS_MIN} krävs` });
  else {
    const [review, cross] = await Promise.all([aiReview(sub, ai.utkast), crossCheck(sub, ai.utkast)]);
    fails.push(...review, ...cross.fails);
    sub.avstamning = { forst: cross.forst, svenskaForst: cross.svenskaForst, svenska: cross.svenska, kallor: cross.kallor, utredda: cross.utredda };
  }
  return fails.sort((a, b) => a.nr - b.nr);
}

// Regler som en omskrivning kan rätta. Bild, avsändare, embargo, dubblett och nyhetsvärde går inte att skriva bort.
const FIXABLE = new Set([3, 6, 7, 9, 10, 11, 13]);

export async function processSubmission(sub) {
  sub.reviewToken ??= randomToken();
  const before = sub.kostnad?.usd ?? 0;
  try {
    sub.ai = await assess(sub);
    const others = await recentTitles(sub.id);
    let fails = await check(sub, sub.ai, others);
    if (fails.length && fails.every((f) => FIXABLE.has(f.nr))) {
      sub.forstaUtkast = { utkast: sub.ai.utkast, fel: describe(fails) };
      sub.ai = await assess(sub, { utkast: sub.ai.utkast, problems: describe(fails) });
      fails = await check(sub, sub.ai, others);
    }
    sub.kvalitet = { godkand: fails.length === 0, fel: describe(fails), kontrollerad: new Date().toISOString() };
    // Med agenterna på går ett godkänt utkast till Jörgen och Åke innan ägaren får det.
    sub.status = fails.length ? 'auto_rejected' : AGENTER_PA ? 'vantar' : 'draft';
  } catch (e) {
    console.error('AI-bedömning misslyckades', e);
    sub.ai = { ...(sub.ai ?? {}), error: String(e.message ?? e) };
    sub.status = 'ai_error';
  }
  await saveSubmission(sub);
  await addSpend((sub.kostnad?.usd ?? 0) - before).catch((e) => console.error('kostnad', e));
  if (sub.status === 'vantar') {
    // Egen körning så att tiden räcker. Går den inte i gång tar bevakningen upp den nästa morgon.
    await startaRedigering(sub.id).catch((e) => console.error('redigering', sub.id, e.message));
    return;
  }
  // Bara utkast som klarat alla regler (eller tekniska fel) mejlas direkt. Underkända hamnar i dagens sammandrag.
  if (sub.status !== 'auto_rejected') await notifyEditor(sub).catch((e) => console.error('Mejl till redaktionen misslyckades', e));
}

export async function startaRedigering(id) {
  const r = await fetch(`${SITE}/api/admin`, { method: 'POST', headers: { authorization: `Bearer ${process.env.ADMIN_TOKEN}`, 'content-type': 'application/json' }, body: JSON.stringify({ action: 'redigera', id }) });
  if (!r.ok) throw new Error(`redigera ${r.status}`);
  return r.json();
}

// Färg efter totalpoäng i nyhetsstjärnan (ägarens beslut): 1–4 röd, 5–8 orange, 9–13 gul, 14–15 grön.
const scoreColor = (n) => (n >= 14 ? '#1a9f4a' : n >= 9 ? '#f2b705' : n >= 5 ? '#f08a24' : '#d7261e');
const C = { brand: '#d7261e', gold: '#f2b705', empty: '#e6e6e6', ok: '#1a7f37', warn: '#b26b00', muted: '#666', line: '#e3e3e3' };
const ELEMENT_TEXT = {
  tajming: 'Påverkar det JUST NU? Bör läsaren agera snart?',
  paverkan: 'Påverkar det läsaren själv, husbilen, ekonomin eller familjen?',
  narhet: 'Rör det husbilar, platser eller företag nära svenska läsare?',
  konflikt: 'Finns tydliga ställningstaganden eller motsättningar?',
  overraskning: '"WTF – det hade jag ingen aning om"',
};
// Enkel markdown till e-post-HTML: mellanrubriker, fetstil, punktlistor och stycken.
function mdToHtml(md) {
  const P = 'font-size:16px;line-height:1.55;margin:0 0 12px';
  return String(md).trim().split(/\n{2,}/).map((block) => {
    const inline = (t) => mdLankar(esc(t)).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
    if (/^##\s/.test(block)) return `<h3 style="font-size:18px;margin:18px 0 6px">${inline(block.replace(/^##\s*/, ''))}</h3>`;
    const lines = block.split('\n');
    if (lines.every((l) => /^\s*[-*]\s/.test(l))) return `<ul style="${P};padding-left:20px">${lines.map((l) => `<li>${inline(l.replace(/^\s*[-*]\s/, ''))}</li>`).join('')}</ul>`;
    return `<p style="${P}">${lines.map(inline).join('<br>')}</p>`;
  }).join('');
}
const box = (inner, extra = '') => `<div style="border:1px solid ${C.line};border-radius:8px;padding:16px 18px;margin:0 0 16px;${extra}">${inner}</div>`;
const h = (t) => `<p style="margin:0 0 10px;font-size:13px;font-weight:bold;letter-spacing:.06em;text-transform:uppercase;color:${C.muted}">${t}</p>`;

// Totalpoäng som en stapel med 15 rutor och gränsen markerad.
function totalHtml(a) {
  const max = a.scoreMax ?? 15;
  const pass = a.score >= MATRIS_MIN;
  const cells = Array.from({ length: max }, (_, i) => {
    const n = i + 1;
    const bg = n <= a.score ? scoreColor(a.score) : C.empty;
    return `<td style="width:${100 / max}%;height:22px;background:${bg};border-right:2px solid #fff;${n === MATRIS_MIN ? `border-right:3px solid #222;` : ''}"></td>`;
  }).join('');
  const labels = Array.from({ length: max }, (_, i) => `<td style="font-size:11px;color:${i + 1 === MATRIS_MIN ? '#222' : '#aaa'};text-align:right;padding-top:2px;${i + 1 === MATRIS_MIN ? 'font-weight:bold' : ''}">${i + 1 === MATRIS_MIN ? `gräns ${MATRIS_MIN}` : i + 1 === max ? max : ''}</td>`).join('');
  return box(`${h('Nyhetsstjärnan – totalt')}
<p style="margin:0 0 8px"><span style="font-size:40px;font-weight:900;color:#111">${a.score}</span><span style="font-size:20px;color:${C.muted}"> / ${max} poäng</span>
&nbsp;<span style="display:inline-block;padding:3px 10px;border-radius:20px;font-size:13px;font-weight:bold;color:#fff;background:${scoreColor(a.score)}">${pass ? 'Godkänd' : 'Under gränsen'}</span></p>
<table style="width:100%;border-collapse:collapse;table-layout:fixed"><tr>${cells}</tr><tr>${labels}</tr></table>
<p style="margin:10px 0 0;font-size:14px;color:#333">${esc(a.motivering ?? '')}</p>`);
}

// Varje element i nyhetsstjärnan med stjärnor, stapel och motivering.
function matrisHtml(m, color = C.gold) {
  if (!m) return '';
  const rows = MATRIS.map((k) => {
    const p = m[k.key]?.poang ?? 0;
    const bar = [1, 2, 3].map((n) => `<td style="width:34px;height:10px;background:${n <= p ? color : C.empty};border-right:2px solid #fff"></td>`).join('');
    return `<tr>
<td style="padding:10px 12px 10px 0;vertical-align:top;width:150px;border-top:1px solid ${C.line}"><strong style="font-size:15px">${esc(k.namn)}</strong><br><span style="font-size:20px;color:${color};letter-spacing:2px">${'★'.repeat(p)}</span><span style="font-size:20px;color:#ccc;letter-spacing:2px">${'★'.repeat(3 - p)}</span><br><table style="border-collapse:collapse;margin-top:2px"><tr>${bar}</tr></table></td>
<td style="padding:10px 0;vertical-align:top;border-top:1px solid ${C.line}"><span style="font-size:12px;color:${C.muted}">${esc(ELEMENT_TEXT[k.key] ?? '')}</span><br><span style="font-size:14px;color:#222">${esc(m[k.key]?.motivering ?? '')}</span></td>
</tr>`;
  }).join('');
  return box(`${h('Nyhetsstjärnan – element för element')}<table style="width:100%;border-collapse:collapse">${rows}</table>`);
}

function reglerHtml(sub) {
  if (!sub.kvalitet) return '';
  const fel = new Set((sub.kvalitet.fel ?? []).map((f) => Number(f.match(/^Regel (\d+)/)?.[1])));
  const items = Object.entries(RULES).map(([nr, text]) => {
    const ok = !fel.has(Number(nr));
    return `<tr><td style="padding:3px 8px 3px 0;color:${ok ? C.ok : C.brand};font-weight:bold;vertical-align:top">${ok ? '✓' : '✗'}</td><td style="padding:3px 0;font-size:13px;color:#333">${nr}. ${esc(text)}</td></tr>`;
  }).join('');
  const n = Object.keys(RULES).length - fel.size;
  return box(`${h(`Kvalitetsregler – ${n} av ${Object.keys(RULES).length} uppfyllda`)}<table style="border-collapse:collapse">${items}</table>`);
}

function avstamningHtml(a) {
  if (!a) return '';
  const rows = BEVAKNING.map((b) => {
    const seen = new Set();
    const hits = [...(a.svenska ?? []), ...(a.kallor ?? [])].filter((k) => k.url.includes(b.domain) && !seen.has(k.url) && seen.add(k.url));
    const status = !hits.length
      ? `<span style="color:${C.muted}">– Inget hittat</span>`
      : hits.map((k) => `${realDiff(k.avvikelser) ? `<span style="color:${C.warn};font-weight:bold">⚠ Avvikelse</span>` : `<span style="color:${C.ok};font-weight:bold">✓ Fakta stämmer</span>`} · <a href="${esc(k.url)}" style="color:${C.brand}">${esc(k.titel || 'artikel')}</a>${realDiff(k.avvikelser) ? `<br><span style="font-size:12px;color:${C.warn}">${esc(k.avvikelser)}</span>` : ''}`).join('<br>');
    return `<tr><td style="padding:7px 12px 7px 0;white-space:nowrap;vertical-align:top;border-top:1px solid ${C.line}"><strong style="font-size:14px">${esc(b.namn)}</strong></td><td style="padding:7px 0;font-size:13px;vertical-align:top;border-top:1px solid ${C.line}">${status}</td></tr>`;
  }).join('');
  const first = a.svenskaForst || !a.svenska?.length;
  const other = a.kallor?.length ? `<p style="margin:12px 0 0;font-size:13px;color:#333"><strong>Övriga källor:</strong> ${a.kallor.map((k) => `<a href="${esc(k.url)}" style="color:${C.brand}">${esc(k.sajt || k.titel || k.url)}</a>${realDiff(k.avvikelser) ? ` <span style="color:${C.warn}">(⚠ ${esc(k.avvikelser)})</span>` : ''}`).join(' · ')}</p>` : '';
  const utr = (a.utredda ?? []).length ? `<div style="margin-top:14px;padding-top:12px;border-top:1px solid ${C.line}"><p style="margin:0 0 6px;font-size:13px;font-weight:bold">Utredda avvikelser</p>${a.utredda.map((u) => `<p style="margin:0 0 8px;font-size:13px">${u.slutsats === 'utkastet_stammer' ? `<span style="color:${C.ok};font-weight:bold">✓ Utkastet stämmer</span>` : u.slutsats === 'kallan_stammer' ? `<span style="color:${C.brand};font-weight:bold">✗ Utkastet var fel</span>` : `<span style="color:${C.warn};font-weight:bold">? Oklart, uppgiften ströks</span>`} · ${esc(u.kalla)}: ${esc(u.text)}<br><span style="color:#333">${esc(u.forklaring)}</span>${u.kallor?.length ? `<br>${u.kallor.map((k) => `<a href="${esc(k.url)}" style="color:${C.brand}">${esc(k.titel || k.url)}</a>`).join(' · ')}` : ''}</p>`).join('')}</div>` : '';
  return box(`${h('Avstämning mot sex externa sajter')}${first ? `<p style="margin:0 0 8px;font-size:14px"><strong style="color:${C.ok}">camperland.se är först</strong> – ingen av sajterna har skrivit om detta ännu.</p>` : ''}<table style="width:100%;border-collapse:collapse">${rows}</table>${other}${utr}`);
}

export function renderEditorMail(sub) {
  const a = sub.ai ?? {};
  const u = a.utkast;
  const flags = a.flaggor ? [
    a.flaggor.reklamsprak && 'reklamspråk',
    a.flaggor.mojlig_dubblett && 'möjlig dubblett',
    a.flaggor.embargo_galler && `embargo gäller (${sub.embargo})`,
    a.flaggor.saknade_fakta?.length && `saknas: ${a.flaggor.saknade_fakta.join(', ')}`,
  ].filter(Boolean) : [];
  const head = sub.status === 'draft' ? `[Klar för godkännande ${a.score}/${a.scoreMax ?? 15}]` : '[Fel i AI]';
  const bodyHtml = u ? mdToHtml(u.body) : '';
  return { subject: `${head} ${u?.title ?? sub.headline}`, html: `<div style="font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;max-width:680px;margin:0 auto;color:#111">
<p style="font-size:22px;font-weight:900;margin:0 0 4px">camper<span style="color:${C.brand}">land</span></p>
<p style="font-size:13px;color:${C.muted};margin:0 0 16px">Inskick <code>${sub.id.slice(0, 8)}</code> · ${sub.type === 'redaktion' ? 'Redaktionens bevakning' : sub.type === 'press' ? 'Pressmeddelande' : 'Läsartips'} · ${esc(sub.company || sub.name)}${sub.company ? '' : ' (privatperson)'}</p>
${a.error ? box(`<strong>AI-bedömningen misslyckades:</strong> ${esc(a.error)}`) : ''}
${u ? box(`${h('Utkast')}<p style="font-size:12px;text-transform:uppercase;color:${C.brand};font-weight:bold;margin:0">${esc(u.section)}${u.sub ? ' · ' + esc(u.sub) : ''}</p>
<h1 style="font-size:28px;line-height:1.15;margin:4px 0 10px">${esc(u.title)}</h1><p style="font-size:17px;font-weight:bold;margin:0 0 12px">${esc(u.lead)}</p><p style="font-size:16px;line-height:1.55;margin:0 0 12px">${bodyHtml}</p>
<p style="font-size:13px;color:${C.muted};margin:8px 0 0">Bildtext: ${esc(u.image_caption)}</p>`, 'border-width:2px;border-color:#111') : ''}
${u && sub.reviewToken ? `<div style="text-align:center;margin:0 0 10px"><a href="${SITE}/api/granska?id=${sub.id}&t=${encodeURIComponent(sub.reviewToken)}" style="display:inline-block;background:#1a9f4a;color:#fff;font-size:18px;font-weight:bold;text-decoration:none;border-radius:8px;padding:16px 34px">Granska och godkänn</a></div><p style="text-align:center;font-size:13px;color:${C.muted};margin:0 0 16px">Du kan ändra texten innan du godkänner. Artikeln läggs på nästa lediga publiceringstid.${sub.images?.length ? '' : ' <strong style="color:#d7261e">Bild saknas: lägg in ett foto från Unsplash eller Pexels i granskningen, annars går den inte att godkänna.</strong>'}</p>` : ''}
${redigeringHtml(sub.redigering)}
${a.error ? '' : totalHtml(a) + matrisHtml(a.matris, scoreColor(a.score))}
${avstamningHtml(sub.avstamning)}
${reglerHtml(sub)}
${flags.length ? box(`${h('Att tänka på')}<p style="margin:0;color:${C.warn};font-size:14px">${esc(flags.join(' · '))}</p>`) : ''}
${sub.type === 'redaktion' ? box(`${h('Källa')}<p style="margin:0;font-size:14px">${esc(sub.company)}${sub.publicerad ? ` · publicerad ${esc(sub.publicerad)}` : ''}<br><a href="${esc(sub.link)}" style="color:${C.brand}">${esc(sub.link)}</a></p>`) : ''}${sub.type === 'redaktion' ? '' : box(`${h('Avsändare')}<p style="margin:0;font-size:14px">${esc(sub.name)}${sub.role ? ', ' + esc(sub.role) : ''}${sub.company ? ', ' + esc(sub.company) + ' (' + esc(sub.orgnr) + (sub.country ? ', ' + esc(sub.country) : '') + ')' : ' (privatperson)'}<br>${esc(sub.email)} · ${esc(sub.phone)}${sub.link ? `<br><a href="${esc(sub.link)}" style="color:${C.brand}">${esc(sub.link)}</a>` : ''}</p>
<p style="margin:10px 0 0;font-size:14px"><strong>Bilder:</strong> ${sub.images?.length ? sub.images.map((i) => `${esc(i.name)} (${i.width}×${i.height}, foto: ${esc(i.credit)})`).join(' · ') : 'inga'}</p>`)}
${box(`${h('Originaltext')}<p style="white-space:pre-wrap;font-size:14px;color:#333;margin:0">${esc(sub.body)}</p>${sub.facts ? `<p style="font-size:14px"><strong>Fakta:</strong> ${esc(sub.facts)}</p>` : ''}${sub.newsvalue ? `<p style="font-size:14px"><strong>Avsändarens motivering:</strong> ${esc(sub.newsvalue)}</p>` : ''}`)}
<p style="font-size:12px;color:#999">${SITE}${sub.kostnad?.usd != null ? ` · AI-kostnad för den här artikeln: ${sub.kostnad.usd.toFixed(3)} USD` : ''}</p></div>` };
}

export function notifyEditor(sub) {
  return sendMail({ to: TO, ...(sub.type === 'redaktion' ? {} : { replyTo: sub.email }), ...renderEditorMail(sub) });
}
