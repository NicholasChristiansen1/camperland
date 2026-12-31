// Kontrollerar räknereglerna i src/lib/rakna.ts och quizet. Kör: node scripts/testa-rakna.mjs
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { lastvikt, slapKorkort, hundraVikt, husbilsskatt } from '../src/lib/rakna.ts';
import { vagavgifter, summa, vinjettAt, tungSchweiz, goMaut, KURS } from '../src/lib/vagavgifter.ts';
import { fragor } from '../src/lib/quiz.ts';

assert.deepEqual(lastvikt(3500, 3000, [140, 65, 55, 160]), { far: 500, lastat: 420, kvar: 80 });
assert.equal(lastvikt(3000, 3500, []), null);

// Transportstyrelsens exempel och gränserna
assert.equal(slapKorkort(2000, 1500), 'B');
assert.equal(slapKorkort(3500, 750), 'B');
assert.equal(slapKorkort(2000, 2000), 'B96');
assert.equal(slapKorkort(2000, 1501), 'B96');
assert.equal(slapKorkort(2250, 2000), 'B96');
assert.equal(slapKorkort(2251, 2000), 'BE');
assert.equal(slapKorkort(3500, 3501), 'for-tung-vagn');
assert.equal(slapKorkort(3501, 500), 'for-tung-bil');
assert.equal(hundraVikt(2140), 1712); // HRF:s exempel, BMW X3
assert.equal(hundraVikt(1800), 1440);

const s = (o) => husbilsskatt({ period: 'fore-2011', bransle: 'diesel', fordonsar: 2005, co2: 0, vikt: 0, ...o });
assert.equal(s({ vikt: 1300 }), 2496);
assert.equal(s({ vikt: 1301 }), 2665);
assert.equal(s({ vikt: 2800 }), 5041);
assert.equal(s({ vikt: 3000 }), 5437);
assert.equal(s({ vikt: 3001 }), 5642);
assert.equal(s({ vikt: 3500, bransle: 'bensin' }), 3713);
assert.equal(s({ period: 'efter-2018', co2: 250, fordonsar: 2021 }), 7048);
assert.equal(s({ period: '2011-2018', co2: 220, fordonsar: 2015 }), Math.floor((360 + 22 * 109) * 2.37 + 250));
assert.equal(s({ period: 'efter-2018', co2: 100, bransle: 'bensin' }), 360);
assert.equal(s({ fordonsar: 1997, vikt: 3500 }), 0);
assert.equal(s({ fordonsar: 1998, vikt: 3500 }), 5642);

// Vägavgifter 2027
const nara = (a, b) => assert.ok(Math.abs(a - b) < 0.01, `${a} är inte ${b}`);
nara(vinjettAt(1).pris, 9.8);
nara(vinjettAt(2).pris, 13);
nara(vinjettAt(11).pris, 26);
nara(vinjettAt(21).pris, 32.6);
nara(vinjettAt(59).pris, 32.6);
nara(vinjettAt(60).pris, 78);
nara(vinjettAt(200).pris, 108.9);
assert.equal(tungSchweiz(1), 25);
assert.equal(tungSchweiz(10), 32.5);
assert.equal(tungSchweiz(30), 58.5);
assert.equal(tungSchweiz(31), 117);
assert.equal(tungSchweiz(365), 650);
nara(goMaut('brenner', 2, 'VI'), (25.87 + 28.61) * 1.2);
nara(goMaut('annan', 3, 'V', 100), 42.22 * 1.2);
nara(goMaut('karawanken', 2, 'VI') - goMaut('karawanken', 2, 'VI', 0, false), 10.36 * 1.2);
const resa = { ekipage: 'husbil', tung: false, lang: true, turOchRetur: true, broavtal: false, oresund: true, storabalt: true, tyskland: true, norge: false };
nara(summa(vagavgifter(resa)), 2820 + 2 * 657 * KURS.DKK);
nara(summa(vagavgifter({ ...resa, broavtal: true })), 1100 + 560 + 2 * 320 * KURS.DKK);
nara(summa(vagavgifter({ ...resa, tung: true, broavtal: true })), 1660 + 2 * 624 * KURS.DKK);
nara(summa(vagavgifter({ ...resa, lang: false })), 1410 + 2 * 240 * KURS.DKK);
nara(summa(vagavgifter({ ...resa, ekipage: 'husvagn', lang: false, tung: true })), 2820 + 2 * 367 * KURS.DKK);
const bara = { ...resa, oresund: false, storabalt: false, tyskland: false };
nara(summa(vagavgifter({ ...bara, osterrike: { vag: 'brenner', vistelse: 'genom', axlar: 2, avgas: 'VI' } })), (19.6 + 26) * KURS.EUR);
nara(summa(vagavgifter({ ...bara, osterrike: { vag: 'karawanken', vistelse: 7, axlar: 2, avgas: 'VI' } })), (13 + 31 + 9.3) * KURS.EUR);
nara(summa(vagavgifter({ ...bara, tung: true, osterrike: { vag: 'brenner', vistelse: 'genom', axlar: 2, avgas: 'VI' } })), (54.48 * 2.4 + 12) * KURS.EUR);
nara(summa(vagavgifter({ ...bara, ekipage: 'husvagn', schweiz: { vistelse: 'genom' } })), 80 * KURS.CHF);
nara(summa(vagavgifter({ ...bara, tung: true, schweiz: { vistelse: 'genom' } })), 50 * KURS.CHF);

assert.equal(fragor.length, 10);
for (const f of fragor) {
  assert.ok(f.svar[f.ratt], f.fraga);
  assert.ok(existsSync(`src/content/articles/sv/${f.slug}.md`), f.slug);
}
console.log('Räknereglerna stämmer');
