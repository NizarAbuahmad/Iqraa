/**
 * The summaries list: which lessons to ask the server about, in parts it will
 * accept, and the rows to draw from its answer. Pure.
 */
export function chunkIds(ids: readonly string[], size = 100): string[][] {
  const parts: string[][] = [];
  for (let i = 0; i < ids.length; i += size) parts.push(ids.slice(i, i + size));
  return parts;
}

export type SummaryRow = { id: string; title: string; available: boolean };

export function buildSummaryRows(
  lessons: readonly { id: string; titleAr: string; titleEn: string }[],
  available: ReadonlySet<string>,
  lang: 'ar' | 'en',
): SummaryRow[] {
  return lessons.map(l => ({
    id: l.id,
    title: (lang === 'ar' ? l.titleAr || l.titleEn : l.titleEn || l.titleAr) || l.id,
    available: available.has(l.id),
  }));
}
