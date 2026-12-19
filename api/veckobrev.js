// Veckobrevet. Vercel Cron (fredag 06 UTC) lägger veckans artiklar i ett utkast i Resend och mejlar redaktionen
// en förhandsvisning med knappen "Skicka veckobrevet". Inget skickas till prenumeranterna utan att ägaren trycker.
import { json, html, esc, sendMail, SITE, TO } from './_lib/common.js';
import { resend, sign, validSig, SEGMENT, NB_FROM } from './_lib/nyhetsbrev.js';
import { LAUNCH_AT } from './_lib/publicering.js';

const DAYS = 7;
const MAX = 12;
const fmt = (d) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Stockholm', day: 'numeric', month: 'long' }).format(d);

function render(items, from, to) {
  const [top, ...rest] = items;
  const row = (a) => `<tr><td style="padding:14px 0;border-bottom:1px solid #e4e4e4"><a href="${esc(a.url)}" style="color:#111;text-decoration:none;font-weight:800;font-size:18px;line-height:1.3">${esc(a.title)}</a>${a.lead ? `<div style="color:#444;font-size:15px;margin-top:4px">${esc(a.lead)}</div>` : ''}</td></tr>`;
  return `<!doctype html><html lang="sv"><body style="margin:0;background:#f5f5f3"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:20px 10px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#fff;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#111">
<tr><td style="padding:18px 24px;border-bottom:3px solid #d7261e"><a href="${SITE}" style="text-decoration:none;color:#111;font-weight:900;font-size:26px;letter-spacing:-1px">camper<span style="color:#d7261e">land</span></a><div style="color:#666;font-size:13px">Veckobrevet · ${esc(from)}–${esc(to)}</div></td></tr>
<tr><td style="padding:8px 24px 0">
${top.image ? `<a href="${esc(top.url)}"><img src="${esc(top.image)}" alt="" width="552" style="width:100%;height:auto;border-radius:4px;margin-top:14px"></a>` : ''}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${row(top)}${rest.map(row).join('')}</table>
<p style="margin:22px 0"><a href="${SITE}" style="background:#d7261e;color:#fff;text-decoration:none;font-weight:700;padding:11px 18px;border-radius:4px;display:inline-block">Fler nyheter på camperland.se</a></p>
<p style="color:#444;font-size:14px">Har du ett tips eller en fråga om husbil? Svara på det här mejlet eller <a href="${SITE}/skicka-in" style="color:#d7261e">skicka in det här</a>.</p>
</td></tr>
<tr><td style="padding:16px 24px;color:#888;font-size:12px;border-top:1px solid #e4e4e4">Du får det här mejlet för att du har anmält dig till camperlands veckobrev. <a href="{{{RESEND_UNSUBSCRIBE_URL}}}" style="color:#888">Avsluta prenumerationen</a> · <a href="${SITE}/integritetspolicy" style="color:#888">Integritetspolicy</a></td></tr>
</table></td></tr></table></body></html>`;
}

async function draft() {
  const now = new Date();
  if (now < LAUNCH_AT) return json(200, { skipped: 'före lansering' });
  if (!process.env.RESEND_NYHETSBREV_KEY) return json(200, { skipped: 'RESEND_NYHETSBREV_KEY saknas' });
  const res = await fetch(`${SITE}/artiklar.json`, { headers: { 'cache-control': 'no-cache' } });
  if (!res.ok) return json(502, { error: `artiklar.json ${res.status}` });
  const since = now.getTime() - DAYS * 864e5;
  const items = (await res.json())
    .filter((a) => a.url && new Date(a.date).getTime() >= since && new Date(a.date) <= now)
    .sort((a, b) => (b.views ?? 0) - (a.views ?? 0) || new Date(b.date) - new Date(a.date))
    .slice(0, MAX);
  if (!items.length) return json(200, { skipped: 'inga artiklar' });

  const from = fmt(new Date(since)), to = fmt(now);
  const subject = items[0].title;
  const body = render(items, from, to);
  const b = await resend('POST', '/broadcasts', {
    segment_id: SEGMENT, from: NB_FROM, reply_to: TO, subject, html: body, name: `Veckobrev ${to}`,
  });
  if (!b.ok) return json(502, { error: `Resend ${b.status}`, data: b.data });
  const id = b.data.id;
  const sendUrl = `${SITE}/api/veckobrev?id=${id}&s=${sign(id)}`;
  await sendMail({
    to: TO,
    subject: `[Veckobrev] Klart att skicka: ${subject}`,
    html: `<p>Veckans brev ligger klart med ${items.length} artiklar. Ingenting har skickats till prenumeranterna än.</p>
<p><a href="${sendUrl}" style="background:#1a9f4a;color:#fff;text-decoration:none;font-weight:700;padding:12px 20px;border-radius:6px;display:inline-block">Granska och skicka veckobrevet</a></p>
<p style="color:#666;font-size:13px">Vill du ändra något först? Öppna utkastet under Broadcasts på resend.com. Ämnesrad: ${esc(subject)}</p><hr>${body}`,
  });
  return json(200, { drafted: id, count: items.length });
}

export async function GET(request) {
  const url = new URL(request.url);
  const id = url.searchParams.get('id');
  if (id) {
    if (!validSig(id, url.searchParams.get('s'))) return html(403, 'Länken fungerar inte', '');
    const b = await resend('GET', `/broadcasts/${encodeURIComponent(id)}`);
    if (!b.ok) return html(404, 'Hittar inte utkastet', '<p>Det kan ha tagits bort i Resend.</p>');
    if (b.data.status !== 'draft') return html(200, 'Redan skickat', `<p>Veckobrevet "${esc(b.data.subject)}" har status <strong>${esc(b.data.status)}</strong>.</p>`);
    return html(200, 'Skicka veckobrevet?', `<p><strong>${esc(b.data.subject)}</strong> skickas till alla prenumeranter. Det går inte att ångra.</p>
<form method="post"><button style="font:inherit;font-weight:700;background:#1a9f4a;color:#fff;border:0;border-radius:6px;padding:12px 20px;cursor:pointer">Skicka nu</button></form>`);
  }
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) return json(401, { error: 'unauthorized' });
  return draft();
}

export async function POST(request) {
  const url = new URL(request.url);
  const id = url.searchParams.get('id');
  if (!id || !validSig(id, url.searchParams.get('s'))) return html(403, 'Länken fungerar inte', '');
  const r = await resend('POST', `/broadcasts/${encodeURIComponent(id)}/send`, {});
  if (!r.ok) return html(502, 'Kunde inte skicka', `<p>Resend svarade ${r.status}: ${esc(JSON.stringify(r.data))}</p>`);
  return html(200, 'Veckobrevet är på väg', '<p>Resend skickar det till alla prenumeranter nu.</p>');
}
