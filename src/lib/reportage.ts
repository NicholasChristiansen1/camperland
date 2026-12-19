// Hjälpfunktioner för vinjetten Reportage (hålls separat från articles.ts för att undvika krockar).
export { articlePath, fmtDate, type Article } from './articles';
import type { Article } from './articles';

/** Ungefärlig lästid i minuter, 200 ord i minuten. */
export const readMinutes = (a: Article) => Math.max(1, Math.round((a.body ?? '').split(/\s+/).filter(Boolean).length / 200));
