// Avsändaren i sidornas dolda uppgifter (schema.org). Skiljer camperland.se från husbilshandlare i andra
// länder som också heter Camperland. Inga personnamn eller bolagsnamn här (ägarens beslut 2026-12-20).
import { site } from '../site.config';

const url = `https://${site.domain}`;
export const organisation = {
  '@type': 'NewsMediaOrganization', '@id': `${url}/#redaktion`, name: site.domain, alternateName: 'Camperland', url,
  description: 'Svensk nyhetssajt om husbil, campervan och husvagn.', email: site.emails.redaktion,
  logo: `${url}/logo-ikon.svg`, ...(site.facebook ? { sameAs: [site.facebook] } : {}),
  correctionsPolicy: `${url}/om-oss#rattelser`, publishingPrinciples: `${url}/om-oss#sa-arbetar-vi`,
};
export const webbplats = {
  '@type': 'WebSite', '@id': `${url}/#webbplats`, name: site.domain, alternateName: 'Camperland', url, inLanguage: 'sv',
  publisher: { '@id': organisation['@id'] },
};
