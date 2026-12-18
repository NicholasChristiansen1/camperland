// Avsändaren klickar här från bekräftelsemejlet. Inskicket sparas för gott, Claude bedömer det och redaktionen får ett mejl.
import { waitUntil } from '@vercel/functions';
import { html, esc, safeEqual, loadSubmission, saveSubmission, keepForever, listSubmissionIds, sendMail, TO, SITE } from './_lib/common.js';
import { hardChecks, aiReview, crossCheck, describe } from './_lib/kvalitet.js';
import { assess, MATRIS, MATRIS_MIN } from './_lib/ai.js';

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
    if (!s || !['draft', 'published'].includes(s.status)) continue;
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
    sub.avstamning = { forst: cross.forst, svenskaForst: cross.svenskaForst, svenska: cross.svenska, kallor: cross.kallor };
  }
  return fails.sort((a, b) => a.nr - b.nr);
}

// Regler som en omskrivning kan rätta. Bild, avsändare, embargo, dubblett och nyhetsvärde går inte att skriva bort.
const FIXABLE = new Set([3, 6, 7, 9, 10, 11, 13]);

async function processSubmission(sub) {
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
    sub.status = fails.length === 0 ? 'draft' : 'auto_rejected';
  } catch (e) {
    console.error('AI-bedömning misslyckades', e);
    sub.ai = { ...(sub.ai ?? {}), error: String(e.message ?? e) };
    sub.status = 'ai_error';
  }
  await saveSubmission(sub);
  // Bara utkast som klarat alla regler (eller tekniska fel) mejlas direkt. Underkända hamnar i dagens sammandrag.
  if (sub.status !== 'auto_rejected') await notifyEditor(sub).catch((e) => console.error('Mejl till redaktionen misslyckades', e));
}

function notifyEditor(sub) {
  const a = sub.ai ?? {};
  const u = a.utkast;
  const flags = a.flaggor ? [
    a.flaggor.reklamsprak && 'reklamspråk',
    a.flaggor.mojlig_dubblett && 'möjlig dubblett',
    a.flaggor.embargo_galler && `embargo gäller (${sub.embargo})`,
    a.flaggor.saknade_fakta?.length && `saknas: ${a.flaggor.saknade_fakta.join(', ')}`,
  ].filter(Boolean) : [];
  const head = sub.status === 'draft' ? `[Klar för godkännande ${a.score}/${a.scoreMax ?? 15}]` : '[Fel i AI]';
  const bodyHtml = u ? esc(u.body).replace(/^## (.*)$/gm, '<h3>$1</h3>').replace(/\n\n/g, '</p><p>').replace(/\n- /g, '<br>• ') : '';
  return sendMail({
    to: TO,
    replyTo: sub.email,
    subject: `${head} ${u?.title ?? sub.headline}`,
    html: `
<p style="font-size:13px;color:#666">Inskick <code>${sub.id}</code> · ${sub.type === 'press' ? 'Pressmeddelande' : 'Läsartips'} · ${esc(sub.company || sub.name)}</p>
${a.error ? `<p><strong>AI-bedömningen misslyckades:</strong> ${esc(a.error)}</p>` : `<p><strong>Nyhetsstjärnan: ${a.score} av ${a.scoreMax ?? 15} poäng</strong> (minst ${MATRIS_MIN} krävs). ${esc(a.motivering)}</p>${matrisHtml(a.matris)}`}
${sub.kvalitet?.godkand ? '<p style="color:#1a7f37"><strong>Klarar alla 13 kvalitetsregler.</strong></p>' : ''}
${avstamningHtml(sub.avstamning)}
${flags.length ? `<p style="color:#a8170f"><strong>Flaggor:</strong> ${esc(flags.join(' · '))}</p>` : ''}
${u ? `<hr><p style="font-size:12px;text-transform:uppercase;color:#d7261e;font-weight:bold">${esc(u.section)}${u.sub ? ' · ' + esc(u.sub) : ''}</p>
<h2 style="font-size:26px;margin:4px 0">${esc(u.title)}</h2><p><strong>${esc(u.lead)}</strong></p><p>${bodyHtml}</p>
<p style="font-size:13px;color:#666">Bildtext: ${esc(u.image_caption)}</p><hr>` : ''}
<p><strong>Publicera:</strong> säg till Claude: <em>publicera inskick ${sub.id.slice(0, 8)}</em>. Vill du ändra något, skriv vad.</p>
<h3>Avsändare</h3>
<p>${esc(sub.name)}${sub.role ? ', ' + esc(sub.role) : ''}${sub.company ? ', ' + esc(sub.company) + ' (' + esc(sub.orgnr) + (sub.country ? ', ' + esc(sub.country) : '') + ')' : ' (privatperson)'}<br>${esc(sub.email)} · ${esc(sub.phone)}${sub.link ? `<br><a href="${esc(sub.link)}">${esc(sub.link)}</a>` : ''}</p>
<h3>Bilder</h3><ul>${sub.images.map((i) => `<li>${esc(i.name)} – ${i.width}×${i.height} – foto: ${esc(i.credit)}</li>`).join('')}</ul>
<h3>Originaltext</h3><p style="white-space:pre-wrap;font-size:14px;color:#333">${esc(sub.body)}</p>
${sub.facts ? `<p><strong>Fakta:</strong> ${esc(sub.facts)}</p>` : ''}${sub.newsvalue ? `<p><strong>Avsändarens motivering:</strong> ${esc(sub.newsvalue)}</p>` : ''}
<p style="font-size:12px;color:#999">${SITE}</p>`,
  });
}

function avstamningHtml(a) {
  if (!a) return '';
  const link = (k) => `<a href="${esc(k.url)}">${esc(k.titel || k.url)}</a>`;
  const sv = a.svenskaForst || !a.svenska?.length
    ? '<p><strong>Svenska sajter:</strong> ingen av de sex bevakade sajterna har skrivit om detta ännu. camperland.se är först.</p>'
    : `<p><strong>Svenska sajter som skrivit om samma sak:</strong></p><ul>${a.svenska.map((k) => `<li>${esc(k.sajt || '')}: ${link(k)}${k.avvikelser ? `<br><span style="color:#a8170f">Avvikelse: ${esc(k.avvikelser)}</span>` : ' – sakuppgifterna stämmer'}</li>`).join('')}</ul>`;
  const other = a.kallor?.length ? `<p><strong>Övriga källor:</strong> ${a.kallor.map((k) => link(k) + (k.avvikelser ? ` (avvikelse: ${esc(k.avvikelser)})` : '')).join(' · ')}</p>` : '';
  return sv + other;
}

function matrisHtml(m) {
  if (!m) return '';
  return `<table style="border-collapse:collapse;font-size:14px;margin:6px 0 12px">${MATRIS.map((k) => {
    const r = m[k.key] ?? {};
    return `<tr><td style="padding:3px 10px 3px 0;white-space:nowrap"><strong>${esc(k.namn)}</strong></td><td style="padding:3px 10px 3px 0;color:#d7261e;white-space:nowrap">${'●'.repeat(r.poang ?? 0)}${'○'.repeat(3 - (r.poang ?? 0))} ${r.poang ?? '?'}/3</td><td style="padding:3px 0;color:#444">${esc(r.motivering ?? '')}</td></tr>`;
  }).join('')}</table>`;
}
