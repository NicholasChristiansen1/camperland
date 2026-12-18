// Vercel Cron vid varje publiceringstid: bygger om sajten när en godkänd artikels tid har passerat,
// och mejlar avsändaren länken när artikeln syns.
import { json, esc, loadSubmission, saveSubmission, sendMail, SITE } from './_lib/common.js';
import { listArticles, saveArticle, rebuildSite, articleUrl, LAUNCH_AT } from './_lib/publicering.js';

export async function runPublish(now = new Date()) {
  const all = await listArticles();
  const due = all.filter((a) => new Date(a.publishAt) <= now && !a.deployedAt);
  let deployment = null;
  // Efter lanseringen byggs sajten om vid varje publiceringstid, så att även schemalagda guider i repot (framtida date) kommer ut.
  if (due.length || now >= LAUNCH_AT) {
    deployment = await rebuildSite();
    for (const a of due) { a.deployedAt = now.toISOString(); await saveArticle(a); }
  }
  // Avsändare får länken när artikeln faktiskt syns på sajten.
  const notified = [];
  for (const a of all.filter((x) => x.deployedAt && !x.notifiedAt && !due.includes(x))) {
    const url = articleUrl(SITE, a);
    const ok = await fetch(url, { method: 'HEAD', redirect: 'manual' }).then((r) => r.status === 200).catch(() => false);
    if (!ok) continue;
    const s = await loadSubmission(a.id).catch(() => null);
    if (s) {
      s.status = 'published'; s.publishedAt = a.publishAt; s.publishedUrl = url; s.publishedTitle = a.title;
      await saveSubmission(s);
      if (s.type !== 'redaktion' && s.email) {
        await sendMail({
          to: s.email,
          subject: `Publicerat på camperland.se: ${a.title}`,
          html: `<p>Hej ${esc(s.name)}!</p><p>Tack för ditt inskick. Nu har vi publicerat en nyhet om det:</p><p><a href="${esc(url)}"><strong>${esc(a.title)}</strong></a></p><p>Dela den gärna. Har du fler nyheter tar vi gärna emot dem på <a href="https://camperland.se/skicka-in">camperland.se/skicka-in</a>.</p><p>Hälsningar<br>Redaktionen, camperland.se</p>`,
          text: `Hej ${s.name}!\n\nNu har vi publicerat en nyhet om ditt inskick:\n${a.title}\n${url}\n\nRedaktionen, camperland.se`,
        }).catch((e) => console.error('notify', e));
      }
    }
    a.notifiedAt = now.toISOString(); await saveArticle(a); notified.push(a.slug);
  }
  return { due: due.map((a) => a.slug), deployment, notified };
}

export async function GET(request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) return json(401, { error: 'unauthorized' });
  return json(200, await runPublish());
}
