// Vercel Cron: redaktionens bevakning av förstahandskällor. Nya nyheter hämtas och skickas genom AI-granskaren.
// Bara utkast som klarar alla kvalitetsregler mejlas till ägaren, med knappen "Granska och godkänn".
import { json, loadSubmission, listSubmissionIds, SITE } from './_lib/common.js';
import { findCandidates, loadSeen, saveSeen, normUrl } from './_lib/bevakning.js';
import { similar } from './_lib/kvalitet.js';
import { startaRedigering } from './bekrafta.js';
import { AGENTER_PA } from './_lib/agenter.js';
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
  const H = { authorization: `Bearer ${process.env.ADMIN_TOKEN}`, 'content-type': 'application/json' };
  const started = await Promise.all(picked.map((p) => fetch(`${SITE}/api/admin`, { method: 'POST', headers: H, body: JSON.stringify({ action: 'redaktion', url: p.url, kalla: p.kalla, titel: p.titel, publicerad: p.publicerad }) }).then((r) => r.ok).catch(() => false)));
  return { usd: meter.usd, found: candidates.length, started: started.filter(Boolean).length, items: picked.map((p) => `${p.kalla}: ${p.titel}`) };
}

// Utkast som väntar på Jörgen och Åke går före nya nyheter, äldst först, så länge dagens tak räcker.
async function startaVantande() {
  if (!AGENTER_PA) return 0;
  const vantar = [];
  for (const { id } of (await listSubmissionIds()).slice(0, 150)) {
    const s = await loadSubmission(id).catch(() => null);
    if (s && ['vantar', 'redigeras'].includes(s.status)) vantar.push(s);
  }
  let n = 0;
  for (const s of vantar.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt))) {
    const r = await startaRedigering(s.id).catch((e) => { console.error('redigering', s.id, e.message); return null; });
    if (r?.started) n++;
    else if (r) break; // taket nått
  }
  return n;
}

export async function GET(request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) return json(401, { error: 'unauthorized' });
  const redigerade = await startaVantande();
  return json(200, { redigerade, ...(await runWatch({ dagar: 2 })) });
}
