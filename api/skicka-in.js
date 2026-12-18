// Tar emot inskick från camperland.se/skicka-in, sparar dem och mejlar en bekräftelselänk till avsändaren.
import { json, esc, randomToken, saveSubmission, sendMail, SITE, ID_RE, FREE_MAIL, UNVERIFIED_TTL_DAYS } from './_lib/common.js';

const TEXT_FIELDS = ['type', 'sender', 'company', 'country', 'orgnr', 'name', 'role', 'email', 'phone', 'category', 'language', 'headline', 'body', 'newsvalue', 'facts', 'link', 'embargo'];
const str = (v, max = 20000) => String(v ?? '').trim().slice(0, max);

export async function POST(request) {
  let d;
  try { d = await request.json(); } catch { return json(400, { message: 'Ogiltigt inskick.' }); }
  if (d.website) return json(200, { message: 'Tack!' }); // honungsfälla för spam

  const id = str(d.id, 64);
  if (!ID_RE.test(id)) return json(400, { message: 'Ogiltigt inskick.' });
  const press = d.type === 'press';
  const f = Object.fromEntries(TEXT_FIELDS.map((k) => [k, str(d[k])]));
  f.type = press ? 'press' : 'tip';
  const company = d.sender !== 'private';
  f.sender = company ? 'company' : 'private';
  if (!company) for (const k of ['company', 'country', 'orgnr', 'role']) f[k] = '';

  const required = ['name', 'email', 'phone', 'headline', 'body',
    ...(company ? ['company', 'country', 'orgnr', 'role'] : []),
    ...(press ? ['category', 'language', 'newsvalue', 'facts', 'link'] : [])];
  const errs = [];
  const missing = required.filter((k) => !f[k]);
  if (missing.length) errs.push(`Saknas: ${missing.join(', ')}.`);
  f.email = f.email.toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email)) errs.push('Ogiltig e-post.');
  if (company && FREE_MAIL.includes(f.email.split('@')[1])) errs.push('Som företag behöver du skicka från företagets e-postadress.');
  if (company && f.country === 'Sverige' && f.orgnr && !/^\d{6}-?\d{4}$/.test(f.orgnr)) errs.push('Svenskt organisationsnummer ska skrivas som 556677-8899.');
  if (f.headline.length > 120) errs.push('Rubriken är för lång.');
  for (let i = 0; i < 6; i++) if (d[`term${i}`] !== 'on') { errs.push('Alla villkor måste godkännas.'); break; }

  const own = (p, kind) => typeof p === 'string' && p.startsWith(`inskick/${id}/${kind}/`);
  const images = (Array.isArray(d.images) ? d.images : []).slice(0, 10).filter((im) => own(im?.pathname, 'bild')).map((im) => ({
    pathname: im.pathname, name: str(im.name, 200), width: Number(im.width) || 0, height: Number(im.height) || 0,
    size: Number(im.size) || 0, credit: str(im.credit, 200),
  }));
  if (images.length < 1) errs.push('Minst en bild krävs.');
  if (images.some((im) => !im.credit)) errs.push('Ange fotograf eller källa för varje bild.');
  if (images.length && !images.some((im) => im.width > im.height)) errs.push('Minst en bild måste vara liggande.');
  const logo = own(d.logo?.pathname, 'logo') ? { pathname: d.logo.pathname, name: str(d.logo.name, 200) } : null;
  const attachment = own(d.attachment?.pathname, 'bilaga') ? { pathname: d.attachment.pathname, name: str(d.attachment.name, 200) } : null;
  if (press && company && !logo) errs.push('Logotyp saknas.');
  if (errs.length) return json(422, { message: errs.join(' ') });

  const sub = {
    id, ...f, images, logo, attachment,
    token: randomToken(), status: 'unverified', createdAt: new Date().toISOString(),
    ip: request.headers.get('x-forwarded-for')?.split(',')[0] ?? null,
  };
  await saveSubmission(sub, { ttlDays: UNVERIFIED_TTL_DAYS });

  const link = `${SITE}/api/bekrafta?id=${id}&t=${sub.token}`;
  try {
    await sendMail({
      to: f.email,
      subject: 'Bekräfta ditt inskick till camperland.se',
      html: `<p>Hej ${esc(f.name)}!</p><p>Tack för ditt inskick <strong>"${esc(f.headline)}"</strong>. Klicka på länken för att bekräfta din e-postadress, så går inskicket vidare till redaktionen:</p><p><a href="${link}">${link}</a></p><p>Bekräftar du inte inom ${UNVERIFIED_TTL_DAYS} dagar raderas inskicket automatiskt.</p><p>Hälsningar<br>Redaktionen, camperland.se</p>`,
      text: `Hej ${f.name}!\n\nTack för ditt inskick "${f.headline}". Bekräfta din e-postadress här:\n${link}\n\nBekräftar du inte inom ${UNVERIFIED_TTL_DAYS} dagar raderas inskicket.\n\nRedaktionen, camperland.se`,
    });
  } catch (e) {
    console.error(e);
    return json(502, { message: 'Vi kunde inte skicka bekräftelsemejlet. Kontrollera adressen och försök igen.' });
  }
  return json(200, { message: `Tack! Vi har skickat en bekräftelselänk till ${f.email}. Klicka på den så går inskicket vidare till redaktionen.` });
}
