// Dagligt sammandrag till redaktionen med inskick som underkändes av kvalitetsreglerna. Körs av Vercel Cron.
import { json, esc, loadSubmission, listSubmissionIds, sendMail, TO } from './_lib/common.js';
import { MATRIS } from './_lib/ai.js';
const matrisRad = (m) => m ? MATRIS.map((k) => `${k.namn} ${m[k.key]?.poang ?? '?'}`).join(' · ') : '';

export async function GET(request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) return json(401, { error: 'unauthorized' });
  const since = Date.now() - 24 * 3600e3;
  const ids = (await listSubmissionIds()).filter((x) => new Date(x.uploadedAt).getTime() >= since - 7 * 864e5);
  const rows = [];
  for (const { id } of ids) {
    const s = await loadSubmission(id).catch(() => null);
    if (s?.status === 'auto_rejected' && new Date(s.kvalitet?.kontrollerad ?? 0).getTime() >= since) rows.push(s);
  }
  if (!rows.length) return json(200, { sent: false, count: 0 });
  await sendMail({
    to: TO,
    subject: `[Sammandrag] ${rows.length} inskick klarade inte kvalitetsreglerna`,
    html: `<p>De här inskicken underkändes automatiskt det senaste dygnet och skickades därför inte till dig. Vill du ändå publicera något, säg till Claude: <em>publicera inskick &lt;id&gt;</em>.</p>` +
      rows.map((s) => `<hr><p><strong>${esc(s.ai?.utkast?.title ?? s.headline)}</strong><br><span style="color:#666;font-size:13px">${s.id.slice(0, 8)} · ${esc(s.company || s.name)} · nyhetsstjärnan ${s.ai?.score ?? '?'}/${s.ai?.scoreMax ?? 15}</span><br><span style="color:#666;font-size:12px">${esc(matrisRad(s.ai?.matris))}</span></p><ul>${(s.kvalitet?.fel ?? []).map((f) => `<li>${esc(f)}</li>`).join('')}</ul>`).join(''),
  });
  return json(200, { sent: true, count: rows.length });
}
