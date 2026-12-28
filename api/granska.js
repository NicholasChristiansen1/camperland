// Ägarens godkännandesida. Länken finns i mejlet [Klar för godkännande]. Ägaren kan ändra rubrik, ingress och text
// och sedan godkänna med en knapp: artikeln läggs då på nästa lediga publiceringstid.
import { esc, safeEqual, loadSubmission, saveSubmission, SITE } from './_lib/common.js';
import { SECTIONS } from './_lib/ai.js';
// Ingen artikel utan bild (ägarens regel 2026-12-19): godkännandet kräver bildadress och fotograf.
const IMG_OK = /^(https:\/\/images\.unsplash\.com\/|https:\/\/images\.pexels\.com\/|\/api\/bild\?id=|\/bilder\/)/;
export function normImage(u) {
  u = String(u ?? '').trim();
  if (!IMG_OK.test(u)) return null;
  if (u.startsWith('https://images.unsplash.com/')) { const x = new URL(u); x.search = '?w=1600&h=900&fit=crop&crop=entropy&q=80&fm=jpg'; return x.toString(); }
  if (u.startsWith('https://images.pexels.com/')) { const x = new URL(u); x.search = '?auto=compress&cs=tinysrgb&w=1600&h=900&fit=crop'; return x.toString(); }
  return u;
}
import { saveArticle, loadArticle, deleteArticle, listArticles, nextSlot, fmtSv, articleUrl } from './_lib/publicering.js';

const page = (title, inner, status = 200) => new Response(`<!doctype html><html lang="sv"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(title)} | camperland</title>
<style>body{font-family:-apple-system,Segoe UI,Roboto,sans-serif;max-width:760px;margin:30px auto;padding:0 16px;color:#111;line-height:1.5}a{color:#d7261e}label{display:block;font-weight:700;margin:14px 0 4px;font-size:14px}input,textarea,select{width:100%;box-sizing:border-box;font:inherit;padding:8px;border:1px solid #bbb;border-radius:6px}textarea{min-height:90px}#body{min-height:380px;font-family:ui-monospace,Menlo,monospace;font-size:14px}.btns{display:flex;gap:10px;margin:20px 0;flex-wrap:wrap}button{font:inherit;font-weight:700;border:0;border-radius:8px;padding:14px 22px;cursor:pointer}.ok{background:#1a9f4a;color:#fff;font-size:17px}.no{background:#eee;color:#111}.muted{color:#666;font-size:14px}.box{border:1px solid #e3e3e3;border-radius:8px;padding:12px 16px;margin:12px 0}.cnt{font-weight:400;color:#666}</style></head>
<body><p><a href="/"><strong style="font-size:20px;color:#111">camper<span style="color:#d7261e">land</span></strong></a></p>${inner}</body></html>`, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'x-robots-tag': 'noindex', 'cache-control': 'no-store' } });

async function auth(id, t) {
  const sub = await loadSubmission(String(id ?? ''));
  return sub && sub.reviewToken && safeEqual(sub.reviewToken, String(t ?? '')) ? sub : null;
}

export async function GET(request) {
  const url = new URL(request.url);
  const sub = await auth(url.searchParams.get('id'), url.searchParams.get('t'));
  if (!sub) return page('Länken fungerar inte', '<h1>Länken fungerar inte</h1>', 404);
  const u = sub.ai?.utkast;
  if (!u) return page('Inget utkast', '<h1>Inskicket har inget utkast</h1>', 404);
  const art = await loadArticle(sub.id);
  const t = esc(url.searchParams.get('t'));
  const status = art
    ? `<div class="box" style="border-color:#1a9f4a"><strong style="color:#1a9f4a">Godkänd.</strong> Publiceras ${esc(fmtSv(art.publishAt))}: <a href="${esc(articleUrl(SITE, art))}">${esc(articleUrl(SITE, art))}</a>. Du kan ändra texten och spara igen, tiden ligger kvar.</div>`
    : sub.status === 'rejected' ? '<div class="box"><strong>Avslagen.</strong> Du kan fortfarande godkänna den.</div>' : '';
  const a = art ?? u;
  const main = sub.images?.find((i) => i.width > i.height && i.credit?.trim());
  const img = art?.image ?? (main ? `/api/bild?id=${sub.id}` : '');
  const imgCredit = art?.imageCredit ?? main?.credit ?? '';
  const imgAlt = art?.imageAlt ?? u.image_caption ?? '';
  return page(`Granska: ${a.title}`, `<p class="muted">Inskick ${esc(sub.id.slice(0, 8))} · nyhetsstjärnan ${sub.ai.score}/${sub.ai.scoreMax ?? 15} · ${esc(sub.company || sub.name)}${sub.link ? ` · <a href="${esc(sub.link)}">originalet</a>` : ''}</p>
${status}
<form method="post">
<input type="hidden" name="id" value="${esc(sub.id)}"><input type="hidden" name="t" value="${t}">
<label for="title">Rubrik <span class="cnt" id="tc"></span></label><input id="title" name="title" value="${esc(a.title)}" maxlength="80" required>${sub.ai.rubrikforslag?.length ? `<p class="muted" style="margin:4px 0 0">Andra förslag: ${sub.ai.rubrikforslag.map(esc).join(' · ')}</p>` : ''}
<label for="seoTitle">Titel i Google (högst 60 tecken, tomt = rubriken)</label><input id="seoTitle" name="seoTitle" value="${esc(a.seoTitle ?? '')}" maxlength="65">
<label for="lead">Ingress</label><textarea id="lead" name="lead" required>${esc(a.lead)}</textarea>
<label for="body">Brödtext (markdown)</label><textarea id="body" name="body" required>${esc(a.body)}</textarea>
<label for="section">Vinjett</label><select id="section" name="section">${SECTIONS.map((s) => `<option${s === a.section ? ' selected' : ''}>${s}</option>`).join('')}</select>
<label for="sub">Undervinjett</label><input id="sub" name="sub" value="${esc(a.sub ?? '')}">
<div class="box"${img ? '' : ' style="border-color:#d7261e"'}><strong>Bild (krävs)</strong>${img ? `<p><img src="${esc(img)}" alt="" style="max-width:100%;border-radius:6px"></p>` : '<p style="color:#d7261e">Artikeln saknar bild. Hitta ett foto på unsplash.com eller pexels.com, högerklicka på bilden och välj "Kopiera bildadress".</p>'}
<label for="image">Bildadress (images.unsplash.com eller images.pexels.com)</label><input id="image" name="image" value="${esc(img)}" required>
<label for="imageCredit">Foto: (Namn / Unsplash)</label><input id="imageCredit" name="imageCredit" value="${esc(imgCredit)}" placeholder="Namn / Unsplash" required>
<label for="imageAlt">Bildbeskrivning (för synskadade, syns inte)</label><input id="imageAlt" name="imageAlt" value="${esc(imgAlt)}"></div>
<div class="btns"><button class="ok" name="action" value="approve">${art ? 'Spara ändringar' : 'Godkänn och schemalägg'}</button><button class="no" name="action" value="reject">${art ? 'Ta bort från schemat' : 'Avslå'}</button></div>
</form>
<script>const i=document.getElementById('title'),c=document.getElementById('tc');const f=()=>{c.textContent=i.value.length+' tecken (20–50)';c.style.color=i.value.length<20||i.value.length>50?'#d7261e':'#666'};i.oninput=f;f();</script>`);
}

export async function POST(request) {
  const f = await request.formData();
  const sub = await auth(f.get('id'), f.get('t'));
  if (!sub) return page('Länken fungerar inte', '<h1>Länken fungerar inte</h1>', 404);
  const back = `/api/granska?id=${sub.id}&t=${encodeURIComponent(sub.reviewToken)}`;

  if (f.get('action') === 'reject') {
    await deleteArticle(sub.id);
    sub.status = 'rejected';
    delete sub.publishAt;
    await saveSubmission(sub);
    return page('Avslagen', `<h1>Avslagen</h1><p>Artikeln publiceras inte. <a href="${back}">Ångra</a></p>`);
  }

  const str = (k, max) => String(f.get(k) ?? '').trim().slice(0, max);
  const title = str('title', 80), lead = str('lead', 1000), body = str('body', 40000);
  const section = SECTIONS.includes(str('section', 40)) ? str('section', 40) : sub.ai.utkast.section;
  if (!title || !lead || !body) return page('Fält saknas', `<h1>Rubrik, ingress och text måste finnas</h1><p><a href="${back}">Tillbaka</a></p>`, 400);
  const image = normImage(f.get('image')), imageCredit = str('imageCredit', 120);
  if (!image || !imageCredit) return page('Bild saknas', `<h1>Varje artikel måste ha en bild</h1><p>Lägg in en bildadress från images.unsplash.com eller images.pexels.com och fotografens namn (Namn / Unsplash). Gå tillbaka med webbläsarens bakåtknapp så finns texten kvar.</p><p><a href="${back}">Tillbaka</a></p>`, 400);

  const all = await listArticles();
  const existing = all.find((x) => x.id === sub.id);
  let slug = existing?.slug ?? sub.ai.utkast.slug;
  if (!existing) { const base = slug; let n = 2; while (all.some((x) => x.slug === slug)) slug = `${base}-${n++}`; }
  const publishAt = existing?.publishAt ?? nextSlot(all.map((x) => x.publishAt)).toISOString();
  const art = {
    id: sub.id, slug, title, seoTitle: str('seoTitle', 65) || undefined, lead, body, section, sub: str('sub', 60), publishAt,
    image, imageAlt: str('imageAlt', 300) || title, imageCredit,
    source: sub.type === 'redaktion' ? sub.company : sub.type === 'press' ? `Pressmeddelande från ${sub.company || sub.name}` : 'Läsartips',
    sourceUrl: sub.link || undefined,
    approvedAt: existing?.approvedAt ?? new Date().toISOString(), editedAt: new Date().toISOString(),
    edited: title !== sub.ai.utkast.title || lead !== sub.ai.utkast.lead || body !== sub.ai.utkast.body.trim(),
    deployedAt: existing?.deployedAt, notifiedAt: existing?.notifiedAt,
  };
  await saveArticle(art);
  sub.status = 'approved';
  sub.publishAt = publishAt;
  await saveSubmission(sub);
  const live = existing?.deployedAt ? ' Artikeln är redan publicerad: ändringen syns efter nästa ombyggnad av sajten.' : '';
  return page('Godkänd', `<h1 style="color:#1a9f4a">Godkänd ✓</h1><p style="font-size:18px">Publiceras <strong>${esc(fmtSv(publishAt))}</strong>.${live}</p><p class="muted">${esc(title)}<br>${esc(articleUrl(SITE, art))}</p><p><a href="${back}">Ändra eller ta bort</a></p>`);
}
