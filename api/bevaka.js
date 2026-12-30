// Vercel Cron: redaktionens bevakning av förstahandskällor. Nya nyheter hämtas och skickas genom AI-granskaren.
// Bara utkast som klarar alla kvalitetsregler mejlas till ägaren, med knappen "Granska och godkänn".
import { json, loadSubmission, listSubmissionIds, SITE } from './_lib/common.js';
import { findCandidates, loadSeen, saveSeen, normUrl, KALLOR } from './_lib/bevakning.js';
import { put } from '@vercel/blob';
import { similar } from './_lib/kvalitet.js';
import { spentToday, addSpend, DAGSBUDGET } from './_lib/claude.js';

export const config = { maxDuration: 300 };

// Högst så här många nya nyheter per dygn går till AI-granskaren (styr kostnaden). Ändras med BEVAKA_MAX_PER_DAG.
const MAX_PER_DAG = Number(process.env.BEVAKA_MAX_PER_DAG) || 2;

export async function runWatch({ dagar = 2, max } = {}) {
  const seen = await loadSeen();
  const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm' });
  const used = seen.dagar?.[today] ?? 0;
  const room = Math.min(max ?? MAX_PER_DAG, MAX_PER_DAG - used);
  if (room <= 0) return { found: 0, started: 0, reason: 'dagens tak nått' };
  if ((await spentToday()) >= DAGSBUDGET) return { found: 0, started: 0, reason: `dagsbudgeten ${DAGSBUDGET} USD är nådd` };

  const meter = {};
  const candidates = await findCandidates({ dagar, max: Math.min(room + 3, 10), redanSett: seen.urls, meter });
  await addSpend(meter.usd);
  // Titlar från inskick de senaste 30 dagarna, för att inte ta samma nyhet från två källor.
  const since = Date.now() - 30 * 864e5;
  const recent = [];
  for (const { id, uploadedAt } of (await listSubmissionIds()).slice(0, 150)) {
    if (new Date(uploadedAt).getTime() < since) break;
    const s = await loadSubmission(id).catch(() => null);
    if (s) recent.push(s.ai?.utkast?.title ?? '', s.headline ?? '');
  }
  // Starta bara nyheter om det finns budget kvar i dag (en nyhet kostar ungefär 0,04–0,10 USD).
  const left = DAGSBUDGET - (await spentToday());
  const budgetRoom = left <= 0 ? 0 : Math.max(1, Math.floor(left / 0.06));
  const picked = [];
  for (const c of candidates) {
    const u = normUrl(c.url);
    if (seen.urls.includes(u) || picked.some((p) => normUrl(p.url) === u)) continue;
    if (recent.some((t) => t && similar(t, c.titel) >= 0.6)) { seen.urls.push(u); continue; }
    picked.push(c);
    if (picked.length >= Math.min(room, budgetRoom)) break;
  }
  seen.urls.push(...picked.map((p) => normUrl(p.url)));
  seen.dagar = { ...Object.fromEntries(Object.entries(seen.dagar ?? {}).slice(-14)), [today]: used + picked.length };
  await saveSeen(seen);
  // Spara vad körningen hittade, så att det går att se varför inget kom fram (Hobby-planen sparar inga gamla loggar).
  await put('bevakning/senaste.json', JSON.stringify({ at: new Date().toISOString(), dagar, usd: meter.usd, hittade: candidates.map((c) => ({ url: c.url, titel: c.titel, publicerad: c.publicerad, vikt: c.vikt, grupp: c.grupp })), valda: picked.map((p) => p.url), raa: meter.raa ?? [] }, null, 1), { access: 'private', contentType: 'application/json', addRandomSuffix: false, allowOverwrite: true }).catch((e) => console.error('senaste', e.message));
  const H = { authorization: `Bearer ${process.env.ADMIN_TOKEN}`, 'content-type': 'application/json' };
  const started = await Promise.all(picked.map((p) => fetch(`${SITE}/api/admin`, { method: 'POST', headers: H, body: JSON.stringify({ action: 'redaktion', url: p.url, kalla: p.kalla, titel: p.titel, publicerad: p.publicerad }) }).then((r) => r.ok).catch(() => false)));
  return { usd: meter.usd, found: candidates.length, started: started.filter(Boolean).length, items: picked.map((p) => `${p.kalla}: ${p.titel}`) };
}

export async function GET(request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) return json(401, { error: 'unauthorized' });
  // Avstängd 2026-12-30: nyhetsbevakningen görs i projektet utan API-kostnad. Slå på igen med BEVAKNING_PA=1 i Vercel.
  if (process.env.BEVAKNING_PA !== '1') return json(200, { skipped: 'bevakningen är avstängd (sätt BEVAKNING_PA=1)' });
  // En källgrupp per dag och sju grupper: varje grupp söks var sjunde dag, så sökningen måste täcka hela veckan
  // (plus en dag marginal). Med bara 2 dagar missades nyheter från fem av sju dagar.
  return json(200, await runWatch({ dagar: KALLOR.length + 1 }));
}
