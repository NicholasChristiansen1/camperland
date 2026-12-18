// Avsändaren klickar här från bekräftelsemejlet. Inskicket sparas för gott, Claude bedömer det och redaktionen får ett mejl.
import { waitUntil } from '@vercel/functions';
import { html, esc, safeEqual, loadSubmission, saveSubmission, keepForever, sendMail, TO, SITE } from './_lib/common.js';
import { assess } from './_lib/ai.js';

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

async function processSubmission(sub) {
  try {
    sub.ai = await assess(sub);
    sub.status = sub.ai.score >= 3 ? 'draft' : 'low';
  } catch (e) {
    console.error('AI-bedömning misslyckades', e);
    sub.ai = { error: String(e.message ?? e) };
    sub.status = 'ai_error';
  }
  await saveSubmission(sub);
  await notifyEditor(sub).catch((e) => console.error('Mejl till redaktionen misslyckades', e));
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
  const head = sub.status === 'draft' ? `[Utkast ${a.score}/5]` : sub.status === 'low' ? `[Lågt ${a.score}/5]` : '[Fel i AI]';
  const bodyHtml = u ? esc(u.body).replace(/^## (.*)$/gm, '<h3>$1</h3>').replace(/\n\n/g, '</p><p>').replace(/\n- /g, '<br>• ') : '';
  return sendMail({
    to: TO,
    replyTo: sub.email,
    subject: `${head} ${u?.title ?? sub.headline}`,
    html: `
<p style="font-size:13px;color:#666">Inskick <code>${sub.id}</code> · ${sub.type === 'press' ? 'Pressmeddelande' : 'Läsartips'} · ${esc(sub.company || sub.name)}</p>
${a.error ? `<p><strong>AI-bedömningen misslyckades:</strong> ${esc(a.error)}</p>` : `<p><strong>Nyhetsvärde ${a.score}/5.</strong> ${esc(a.motivering)}</p>`}
${flags.length ? `<p style="color:#a8170f"><strong>Flaggor:</strong> ${esc(flags.join(' · '))}</p>` : ''}
${u ? `<hr><p style="font-size:12px;text-transform:uppercase;color:#d7261e;font-weight:bold">${esc(u.section)}${u.sub ? ' · ' + esc(u.sub) : ''}</p>
<h2 style="font-size:26px;margin:4px 0">${esc(u.title)}</h2><p><strong>${esc(u.lead)}</strong></p><p>${bodyHtml}</p>
<p style="font-size:13px;color:#666">Bildtext: ${esc(u.image_caption)}</p><hr>` : ''}
<p><strong>Publicera:</strong> säg till Claude: <em>publicera inskick ${sub.id.slice(0, 8)}</em>. Vill du ändra något, skriv vad.</p>
<h3>Avsändare</h3>
<p>${esc(sub.name)}${sub.role ? ', ' + esc(sub.role) : ''}${sub.company ? ', ' + esc(sub.company) + ' (' + esc(sub.orgnr) + ')' : ''}<br>${esc(sub.email)} · ${esc(sub.phone)}${sub.link ? `<br><a href="${esc(sub.link)}">${esc(sub.link)}</a>` : ''}</p>
<h3>Bilder</h3><ul>${sub.images.map((i) => `<li>${esc(i.name)} – ${i.width}×${i.height} – foto: ${esc(i.credit)}</li>`).join('')}</ul>
<h3>Originaltext</h3><p style="white-space:pre-wrap;font-size:14px;color:#333">${esc(sub.body)}</p>
${sub.facts ? `<p><strong>Fakta:</strong> ${esc(sub.facts)}</p>` : ''}${sub.newsvalue ? `<p><strong>Avsändarens motivering:</strong> ${esc(sub.newsvalue)}</p>` : ''}
<p style="font-size:12px;color:#999">${SITE}</p>`,
  });
}
