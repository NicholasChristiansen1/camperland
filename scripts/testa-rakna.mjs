// Kontrollerar räknereglerna i src/lib/rakna.ts och quizet. Kör: node scripts/testa-rakna.mjs
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { lastvikt, slapKorkort, hundraVikt, husbilsskatt } from '../src/lib/rakna.ts';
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

assert.equal(fragor.length, 10);
for (const f of fragor) {
  assert.ok(f.svar[f.ratt], f.fraga);
  assert.ok(existsSync(`src/content/articles/sv/${f.slug}.md`), f.slug);
}
console.log('Räknereglerna stämmer');
