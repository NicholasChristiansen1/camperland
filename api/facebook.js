// Facebook-sidan.
// GET ?koppla=1      → skickar ägaren till Facebooks inloggning (görs en gång, och igen om kopplingen bryts).
// GET ?code=&state=  → Facebook skickar tillbaka hit; sidtoken sparas.
// GET ?dela=/vinjett/slug → som koppla, men delar den artikeln direkt efter inloggningen.
// GET ?status=1      → visar om sidan är kopplad.
// GET (Vercel Cron)  → meddelar sökmotorerna (IndexNow) och delar nya artiklar på sidan.
import { json, html, esc, sendMail, TO, SITE } from './_lib/common.js';
import { pingIndexNow } from './_lib/indexnow.js';
import { connect, followers, shareNew, shareOne, loadConnection, makeState, readState, SCOPES, REDIRECT, PAGE_ID } from './_lib/facebook.js';

export async function GET(request) {
  const url = new URL(request.url);
  const q = url.searchParams;

  if (q.has('koppla') || q.has('dela')) {
    const path = q.get('dela') ?? '';
    if (path && !/^\/[a-z0-9-]+\/[a-z0-9-]+$/.test(path)) return html(400, 'Ogiltig artikel', '');
    if (!process.env.FB_APP_ID || !process.env.FB_APP_SECRET) return html(500, 'Inte klart än', '<p>FB_APP_ID och FB_APP_SECRET saknas i Vercel.</p>');
    const dialog = new URL('https://www.facebook.com/dialog/oauth');
    dialog.search = new URLSearchParams({ client_id: process.env.FB_APP_ID, redirect_uri: REDIRECT, state: makeState(path), scope: SCOPES.join(','), response_type: 'code' }).toString();
    return Response.redirect(dialog.toString(), 302);
  }

  if (q.has('code') || q.has('error')) {
    if (q.has('error')) return html(400, 'Kopplingen avbröts', `<p>${esc(q.get('error_description') ?? q.get('error'))}</p><p><a href="/api/facebook?koppla=1">Försök igen</a></p>`);
    const st = readState(q.get('state'));
    if (!st) return html(400, 'Länken har gått ut', '<p><a href="/api/facebook?koppla=1">Börja om</a></p>');
    try {
      const r = await connect(q.get('code'));
      if (!r.ok) return html(400, 'Hittar inte sidan', `<p>Inloggningen gick bra, men sidan ${esc(PAGE_ID)} fanns inte bland dina sidor. Kryssa i Camperland när Facebook frågar vilka sidor appen får använda.</p><p>Sidor som hittades: ${esc(r.pages.join(', ') || 'inga')}</p><p><a href="/api/facebook?koppla=1">Försök igen</a></p>`);
      if (st.path) {
        const s = await shareOne(st.path);
        if (s.error) return html(404, 'Hittar inte artikeln', `<p>${esc(s.error)}</p>`);
        return html(200, s.already ? 'Redan delad' : 'Delad på Facebook', `<p><strong>${esc(s.title)}</strong> ${s.already ? 'var redan delad' : 'är nu delad'} på ${esc(r.pageName)}.</p><p><a href="https://www.facebook.com/${esc(r.pageId ?? '')}">Till sidan</a></p>`);
      }
      await sendMail({ to: TO, subject: `Facebook kopplat: ${r.pageName}`, html: `<p>camperland.se delar nu nya artiklar på Facebook-sidan ${esc(r.pageName)} automatiskt.</p>` }).catch(() => {});
      return html(200, 'Klart!', `<p>Facebook-sidan <strong>${esc(r.pageName)}</strong> är kopplad. Nya artiklar delas automatiskt efter varje publiceringstid.</p><p><a href="/">Till camperland.se</a></p>`);
    } catch (e) {
      console.error(e);
      return html(502, 'Något gick fel', `<p>Facebook svarade: ${esc(e.message)}</p><p><a href="/api/facebook?koppla=1">Försök igen</a></p>`);
    }
  }

  if (q.has('status')) {
    const c = await loadConnection();
    const n = c ? await followers(c) : null;
    return html(200, 'Facebook', c ? `<p>Kopplad till <strong>${esc(c.pageName)}</strong> sedan ${esc(c.connectedAt.slice(0, 10))}.</p>${n === null ? '' : `<p>Följare: <strong>${n}</strong></p>`}` : '<p>Inte kopplad. <a href="/api/facebook?koppla=1">Koppla Facebook-sidan</a></p>');
  }

  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) return json(401, { error: 'unauthorized' });
  // Ett fel hos IndexNow får aldrig stoppa delningen på Facebook.
  const indexnow = await pingIndexNow().catch((e) => { console.error('indexnow', e); return { error: e.message }; });
  try {
    return json(200, { ...(await shareNew()), indexnow });
  } catch (e) {
    console.error(e);
    // 190 = ogiltig token (t.ex. bytt lösenord). Be ägaren koppla om.
    if (e.code === 190) {
      await sendMail({ to: TO, subject: '[Facebook] Kopplingen har brutits', html: `<p>camperland.se kan inte längre dela på Facebook (${esc(e.message)}). Logga in igen här, det tar en minut:</p><p><a href="${SITE}/api/facebook?koppla=1">Koppla Facebook-sidan</a></p>` }).catch(() => {});
    }
    return json(502, { error: e.message });
  }
}
