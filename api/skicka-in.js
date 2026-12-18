// Vercel Function: tar emot inskick från camperland.se/skicka-in.
// Steg 1 (nu): kontrollerar fälten igen på servern och mejlar inskicket till redaktionen via Resend,
//   om RESEND_API_KEY och SUBMISSIONS_TO är satta i Vercel. Annars svarar den att formuläret inte är i drift.
// Steg 2 (nästa): bilduppladdning till Vercel Blob, e-postverifiering med länk, AI-bedömning och utkastlista.

const FREE = ['gmail.com', 'googlemail.com', 'hotmail.com', 'hotmail.se', 'outlook.com', 'outlook.se', 'live.com', 'live.se', 'msn.com', 'yahoo.com', 'yahoo.se', 'icloud.com', 'me.com', 'aol.com', 'gmx.de', 'gmx.net', 'web.de', 'proton.me', 'protonmail.com'];
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8' } });
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export async function POST(request) {
  let d;
  try { d = await request.json(); } catch { return json(400, { message: 'Ogiltigt inskick.' }); }
  if (d.website) return json(200, { message: 'Tack!' }); // honungsfälla för spam

  const press = d.type === 'press';
  const required = press
    ? ['company', 'orgnr', 'name', 'role', 'email', 'phone', 'category', 'language', 'headline', 'body', 'newsvalue', 'facts', 'link']
    : ['name', 'email', 'phone', 'headline', 'body'];
  const missing = required.filter((k) => !String(d[k] ?? '').trim());
  const errs = [];
  if (missing.length) errs.push(`Saknas: ${missing.join(', ')}`);
  const email = String(d.email ?? '').toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) errs.push('Ogiltig e-post.');
  if (press && FREE.includes(email.split('@')[1])) errs.push('Företagsadress krävs för pressmeddelanden.');
  if (String(d.headline ?? '').length > 120) errs.push('Rubriken är för lång.');
  if (press && String(d.body ?? '').trim().length < 800) errs.push('Texten är för kort.');
  const imgs = Array.isArray(d.images) ? d.images : [];
  if (imgs.length < 1 || imgs.length > 10) errs.push('1–10 bilder krävs.');
  for (let i = 0; i < 6; i++) if (d[`term${i}`] !== 'on') { errs.push('Alla villkor måste godkännas.'); break; }
  if (errs.length) return json(422, { message: errs.join(' ') });

  const key = process.env.RESEND_API_KEY;
  const to = process.env.SUBMISSIONS_TO;
  if (!key || !to) {
    return json(503, { message: 'Formuläret är inte i drift ännu. Mejla tills vidare till redaktion@camperland.se med text och bilder.' });
  }

  const rows = Object.entries(d).filter(([k]) => !k.startsWith('term') && k !== 'images' && k !== 'website')
    .map(([k, v]) => `<tr><th align="left" valign="top">${esc(k)}</th><td style="white-space:pre-wrap">${esc(v)}</td></tr>`).join('');
  const imgRows = imgs.map((im) => `<li>${esc(im.name)} – ${esc(im.width)}×${esc(im.height)} – foto: ${esc(im.credit)}</li>`).join('');
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      from: process.env.SUBMISSIONS_FROM ?? 'camperland.se <inskick@mail.camperland.se>',
      to: [to], reply_to: email,
      subject: `[${press ? 'Press' : 'Tips'}] ${String(d.headline).slice(0, 120)}`,
      html: `<table>${rows}</table><h3>Bilder</h3><ul>${imgRows}</ul>`,
    }),
  });
  if (!res.ok) return json(502, { message: 'Kunde inte ta emot inskicket just nu. Försök igen om en stund.' });
  return json(200, { message: 'Tack! Vi har tagit emot ditt inskick. Redaktionen hör av sig om vi behöver bilderna i full upplösning.' });
}
