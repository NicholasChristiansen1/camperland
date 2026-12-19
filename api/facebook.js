// Facebook-sidan.
// GET ?koppla=1      → skickar ägaren till Facebooks inloggning (görs en gång, och igen om kopplingen bryts).
// GET ?code=&state=  → Facebook skickar tillbaka hit; sidtoken sparas.
// GET ?status=1      → visar om sidan är kopplad.
// GET (Vercel Cron)  → delar nya artiklar på sidan.
import { json, html, esc, sendMail, TO, SITE } from './_lib/common.js';
import { connect, shareNew, loadConnection, makeState, validState, SCOPES, REDIRECT, PAGE_ID } from './_lib/facebook.js';

export async function GET(request) {
  const url = new URL(request.url);
  const q = url.searchParams;

  if (q.has('koppla')) {
    if (!process.env.FB_APP_ID || !process.env.FB_APP_SECRET) return html(500, 'Inte klart än', '<p>FB_APP_ID och FB_APP_SECRET saknas i Vercel.</p>');
    const dialog = new URL('https://www.facebook.com/dialog/oauth');
    dialog.search = new URLSearchParams({ client_id: process.env.FB_APP_ID, redirect_uri: REDIRECT, state: makeState(), scope: SCOPES.join(','), response_type: 'code' }).toString();
    return Response.redirect(dialog.toString(), 302);
  }

  if (q.has('code') || q.has('error')) {
    if (q.has('error')) return html(400, 'Kopplingen avbröts', `<p>${esc(q.get('error_description') ?? q.get('error'))}</p><p><a href="/api/facebook?koppla=1">Försök igen</a></p>`);
    if (!validState(q.get('state'))) return html(400, 'Länken har gått ut', '<p><a href="/api/facebook?koppla=1">Börja om</a></p>');
    try {
      const r = await connect(q.get('code'));
      if (!r.ok) return html(400, 'Hittar inte sidan', `<p>Inloggningen gick bra, men sidan ${esc(PAGE_ID)} fanns inte bland dina sidor. Kryssa i Camperland när Facebook frågar vilka sidor appen får använda.</p><p>Sidor som hittades: ${esc(r.pages.join(', ') || 'inga')}</p><p><a href="/api/facebook?koppla=1">Försök igen</a></p>`);
      await sendMail({ to: TO, subject: `Facebook kopplat: ${r.pageName}`, html: `<p>camperland.se delar nu nya artiklar på Facebook-sidan ${esc(r.pageName)} automatiskt.</p>` }).catch(() => {});
      return html(200, 'Klart!', `<p>Facebook-sidan <strong>${esc(r.pageName)}</strong> är kopplad. Nya artiklar delas automatiskt efter varje publiceringstid.</p><p><a href="/">Till camperland.se</a></p>`);
    } catch (e) {
      console.error(e);
      return html(502, 'Något gick fel', `<p>Facebook svarade: ${esc(e.message)}</p><p><a href="/api/facebook?koppla=1">Försök igen</a></p>`);
    }
  }

  if (q.has('status')) {
    const c = await loadConnection();
    return html(200, 'Facebook', c ? `<p>Kopplad till <strong>${esc(c.pageName)}</strong> sedan ${esc(c.connectedAt.slice(0, 10))}.</p>` : '<p>Inte kopplad. <a href="/api/facebook?koppla=1">Koppla Facebook-sidan</a></p>');
  }

  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) return json(401, { error: 'unauthorized' });
  try {
    return json(200, await shareNew());
  } catch (e) {
    console.error(e);
    // 190 = ogiltig token (t.ex. bytt lösenord). Be ägaren koppla om.
    if (e.code === 190) {
      await sendMail({ to: TO, subject: '[Facebook] Kopplingen har brutits', html: `<p>camperland.se kan inte längre dela på Facebook (${esc(e.message)}). Logga in igen här, det tar en minut:</p><p><a href="${SITE}/api/facebook?koppla=1">Koppla Facebook-sidan</a></p>` }).catch(() => {});
    }
    return json(502, { error: e.message });
  }
}
