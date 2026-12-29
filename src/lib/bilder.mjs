// Bredder som varje bild i public/bilder görs i, och var varianten ligger.
export const bredder = [400, 800, 1200];
export const variant = (src, bredd) => {
  const m = src.match(/^\/bilder\/([^/]+)\.(jpe?g|png|webp)$/i);
  return m ? `/bilder/sm/${m[1]}-${bredd}.webp` : '';
};
