// Visar vad Jörgen och Åke gjort, i mejlet till ägaren och på granskningssidan. Syns aldrig för läsarna.
import { esc } from './common.js';

// Gör om [text](https://...) till länkar i redan skyddad (esc) text.
export const mdLankar = (t) => t.replace(/\[([^\]]+)\]\((https:\/\/[^\s)]+)\)/g, '<a href="$2" style="color:#d7261e">$1</a>');

const ALLVAR = { 1: ['Smaksak', '#666'], 2: ['Bör rättas', '#b26b00'], 3: ['Allvarligt', '#d7261e'] };
const ruta = (inner, farg = '#e3e3e3') => `<div style="border:1px solid ${farg};border-radius:8px;padding:16px 18px;margin:0 0 16px">${inner}</div>`;
const rubrik = (t) => `<p style="margin:0 0 10px;font-size:13px;font-weight:bold;letter-spacing:.06em;text-transform:uppercase;color:#666">${t}</p>`;
const lank = (u) => /^https:\/\//.test(u) ? `<a href="${esc(u)}" style="color:#d7261e">${esc(new URL(u).hostname.replace(/^www\./, ''))}</a>` : esc(u);

export function redigeringHtml(r, { fore = false } = {}) {
  if (!r) return '';
  if (r.fel) return ruta(`<strong style="color:#d7261e">Jörgen och Åke har inte läst den här artikeln.</strong><br><span style="font-size:14px">Steget misslyckades ${esc(r.forsok)} gånger (${esc(r.fel)}). Texten är AI-granskarens utkast.</span>`, '#d7261e');
  if (!r.ake) return '';
  const inv = r.ake.invandningar.map((i) => {
    const [t, c] = ALLVAR[i.allvar];
    return `<div style="border-top:1px solid #e3e3e3;padding:10px 0"><p style="margin:0 0 4px;font-size:16px">"${esc(i.kommentar)}" <span style="font-size:12px;font-weight:bold;color:${c}">${t}</span></p>
<p style="margin:0;font-size:14px;color:#333">${esc(i.problem)}</p>
<p style="margin:4px 0 0;font-size:14px;color:${i.svar ? '#1a7f37' : '#b26b00'}">${i.svar ? `<strong>Jörgen svarar:</strong> ${esc(i.svar)}` : `<strong>Inte åtgärdat.</strong> Förslag: ${esc(i.forslag)}`}</p></div>`;
  }).join('');
  const jorgen = r.version === 'original'
    ? `<p style="margin:0;font-size:14px;color:#b26b00"><strong>Jörgens version klarade inte faktagranskningen.</strong> Du ser AI-granskarens utkast. Åkes kritik gäller Jörgens version.</p>`
    : `${r.version === 'forsta' && r.underkant?.length ? '<p style="margin:0 0 8px;font-size:14px;color:#b26b00">Jörgens rättning efter Åkes kritik höll inte. Du ser versionen före rättningen.</p>' : ''}<ul style="margin:0;padding-left:20px;font-size:14px">${r.andringar.map((a) => `<li>${esc(a)}</li>`).join('')}</ul>`;
  const fakta = r.nyaFakta.length ? `<p style="margin:12px 0 4px;font-size:13px;font-weight:bold">Nya uppgifter med källa</p>${r.nyaFakta.map((f) => `<p style="margin:0 0 6px;font-size:14px">${esc(f.pastaende)} (${lank(f.url)})<br><span style="font-size:12px;color:#666">"${esc(f.citat)}"</span></p>`).join('')}` : '';
  const fel = r.underkant?.length ? `<p style="margin:12px 0 4px;font-size:13px;font-weight:bold">Det här stoppades i kontrollen</p><ul style="margin:0;padding-left:20px;font-size:13px;color:#666">${r.underkant.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>` : '';
  const innan = fore ? `<details style="margin-top:12px;font-size:14px"><summary style="cursor:pointer;font-weight:bold">Visa texten före Jörgen</summary><p><strong>${esc(r.fore.title)}</strong></p><p><strong>${esc(r.fore.lead)}</strong></p><p style="white-space:pre-wrap">${esc(r.fore.body)}</p></details>` : '';
  return ruta(`${rubrik(`Åke, kritisk läsare: ${r.ake.betyg} av 5`)}<p style="margin:0 0 10px;font-size:16px">"${esc(r.ake.omdome)}"</p>${inv || '<p style="margin:0;font-size:14px;color:#1a7f37">Inga invändningar.</p>'}`)
    + ruta(`${rubrik('Jörgen, webbredaktör')}${jorgen}${fakta}${fel}${innan}`);
}
