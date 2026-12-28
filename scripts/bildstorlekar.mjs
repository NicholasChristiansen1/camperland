// Gör mindre webp-varianter av bilderna i public/bilder, så att mobilen slipper ladda ner 1 600 px breda bilder.
// Körs före varje bygge. Hoppar över varianter som är nyare än originalet.
import { readdirSync, mkdirSync, statSync, existsSync } from 'node:fs';
import sharp from 'sharp';
import { bredder, variant } from '../src/lib/bilder.mjs';
mkdirSync('public/bilder/sm', { recursive: true });
let n = 0;
for (const f of readdirSync('public/bilder')) {
  const fil = `public/bilder/${f}`;
  for (const b of bredder) {
    const p = variant(`/bilder/${f}`, b);
    if (!p) continue;
    const ut = `public${p}`;
    if (existsSync(ut) && statSync(ut).mtimeMs >= statSync(fil).mtimeMs) continue;
    await sharp(fil).rotate().resize({ width: b, withoutEnlargement: true }).webp({ quality: 74 }).toFile(ut);
    n++;
  }
}
console.log(`Bildstorlekar: ${n} nya`);
