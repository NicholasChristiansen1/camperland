// Räknereglerna bakom verktygen i artiklarna. Testas av scripts/testa-rakna.mjs.

/** Får lasta, har lastat och kvar i kilo. null om vikterna är orimliga. */
export function lastvikt(totalvikt: number, tjanstevikt: number, last: number[]) {
  const far = totalvikt - tjanstevikt;
  if (!(tjanstevikt > 0) || far <= 0) return null;
  const lastat = last.reduce((a, b) => a + b, 0);
  return { far, lastat, kvar: far - lastat };
}

/** Behörighet för personbil med husvagn (Transportstyrelsen). Totalvikterna avgör, inte vad ekipaget väger. */
export function slapKorkort(bil: number, vagn: number) {
  if (bil > 3500) return 'for-tung-bil';
  if (vagn <= 750 || bil + vagn <= 3500) return 'B';
  if (bil + vagn <= 4250) return 'B96';
  return vagn <= 3500 ? 'BE' : 'for-tung-vagn';
}

/** Husvagnens högsta totalvikt i förslaget om 100 km/tim: 0,8 gånger bilens tjänstevikt. */
export const hundraVikt = (tjanstevikt: number) => Math.floor((tjanstevikt * 8) / 10);

// Skatteverkets tabell 6 (inte diesel) och 61 (diesel) för personbil klass II, kronor per helår.
// Första värdet gäller till och med 1 300 kg, sedan 100 kg per steg, sista från 3 001 kg.
const bensin = [889, 1098, 1285, 1472, 1660, 1807, 1954, 2101, 2248, 2395, 2542, 2689, 2836, 2983, 3130, 3277, 3424, 3571, 3713];
const diesel = [2496, 2665, 2731, 2797, 2863, 3061, 3259, 3457, 3655, 3853, 4051, 4249, 4447, 4645, 4843, 5041, 5239, 5437, 5642];

export interface SkattIn { period: 'fore-2011' | '2011-2018' | 'efter-2018'; bransle: 'diesel' | 'bensin'; fordonsar: number; co2: number; vikt: number }

/** Fordonsskatt per år för husbil registrerad som personbil, i hela kronor. */
export function husbilsskatt({ period, bransle, fordonsar, co2, vikt }: SkattIn, ar = 2027) {
  if (fordonsar > 0 && ar - fordonsar >= 30) return 0;
  if (period === 'fore-2011') {
    const steg = Math.min(18, Math.max(0, Math.ceil((vikt - 1300) / 100)));
    return (bransle === 'diesel' ? diesel : bensin)[steg];
  }
  const grund = 360 + 22 * Math.max(0, co2 - 111);
  if (bransle === 'bensin') return grund;
  return Math.floor(period === '2011-2018' ? grund * 2.37 + 250 : grund + 13.52 * co2 + 250);
}
