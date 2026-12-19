// Anmälan till veckobrevet med dubbel bekräftelse (double opt-in).
// POST: tar emot e-post + samtycke och mejlar en bekräftelselänk.
// GET ?t=: visar en knapp (så att mejlskannrar som öppnar länkar inte bekräftar åt någon). POST ?t=: bekräftar.
import { json, html, esc, randomToken, sendMail, SITE } from './_lib/common.js';
import { savePending, loadPending, deletePending, saveConsent, addSubscriber, CONFIRM_TTL_DAYS, CONSENT_TEXT, CONSENT_VERSION } from './_lib/nyhetsbrev.js';

export async function POST(request) {
  if (new URL(request.url).searchParams.has('t')) return confirm(request);
  let d;
  try { d = await request.json(); } catch { return json(400, { message: 'Något gick fel. Försök igen.' }); }
  if (d.website) return json(200, { message: 'Tack!' }); // honungsfälla för spam
  if (!process.env.RESEND_NYHETSBREV_KEY) return json(503, { message: 'Veckobrevet startar snart.' });
  const email = String(d.email ?? '').trim().toLowerCase().slice(0, 320);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(email)) return json(422, { message: 'Skriv en giltig e-postadress.' });
  if (d.samtycke !== true) return json(422, { message: 'Kryssa i rutan för att godkänna utskicken.' });

  const token = randomToken();
  await savePending(token, {
    email, requestedAt: new Date().toISOString(), source: String(d.source ?? '').slice(0, 100),
    ip: request.headers.get('x-forwarded-for')?.split(',')[0] ?? null, consentText: CONSENT_TEXT, consentVersion: CONSENT_VERSION,
  });
  const link = `${SITE}/api/nyhetsbrev?t=${token}`;
  try {
    await sendMail({
      to: email,
      subject: 'Bekräfta din prenumeration på camperlands veckobrev',
      html: `<p>Hej!</p><p>Någon, förhoppningsvis du, vill få camperlands veckobrev till den här adressen. Klicka på länken för att bekräfta:</p><p><a href="${link}">${link}</a></p><p>Var det inte du? Gör ingenting, så får du inga fler mejl från oss. Länken slutar gälla efter ${CONFIRM_TTL_DAYS} dagar.</p><p>Hälsningar<br>Redaktionen, camperland.se</p>`,
      text: `Hej!\n\nBekräfta din prenumeration på camperlands veckobrev:\n${link}\n\nVar det inte du? Gör ingenting, så får du inga fler mejl från oss.\n\nRedaktionen, camperland.se`,
    });
  } catch (e) {
    console.error(e);
    return json(502, { message: 'Vi kunde inte skicka bekräftelsemejlet just nu. Försök igen senare.' });
  }
  return json(200, { message: `Nästan klart! Vi har skickat en bekräftelselänk till ${email}.` });
}

const gone = () => html(404, 'Länken fungerar inte', '<p>Länken är redan använd eller har gått ut. <a href="/nyhetsbrev">Anmäl dig igen</a>.</p>');

export async function GET(request) {
  const token = new URL(request.url).searchParams.get('t') ?? '';
  const rec = await loadPending(token);
  if (!rec) return gone();
  return html(200, 'Bekräfta prenumerationen', `<p>Klicka på knappen så börjar ${esc(rec.email)} få camperlands veckobrev.</p><form method="post" action="/api/nyhetsbrev?t=${esc(token)}"><button style="font:inherit;font-weight:700;background:#d7261e;color:#fff;border:0;border-radius:6px;padding:12px 20px;cursor:pointer">Ja, bekräfta</button></form>`);
}

async function confirm(request) {
  const token = new URL(request.url).searchParams.get('t') ?? '';
  const rec = await loadPending(token);
  if (!rec) return gone();
  try {
    await addSubscriber(rec.email);
  } catch (e) {
    console.error(e);
    return html(502, 'Något gick fel', '<p>Vi kunde inte registrera prenumerationen just nu. Klicka på länken igen om en stund.</p>');
  }
  await saveConsent({ ...rec, confirmedAt: new Date().toISOString() });
  await deletePending(token);
  return html(200, 'Klart, välkommen!', `<p>${esc(rec.email)} får nu camperlands veckobrev. Du kan avsluta när som helst via länken längst ner i varje utskick.</p><p><a href="/">Till camperland.se</a></p>`);
}
