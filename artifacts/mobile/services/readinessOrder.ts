/**
 * How a class's readiness-check results shape the lesson plan's prior-knowledge
 * review: which concepts come first, which get only a quick oral question.
 *
 * Import-free on purpose: the offline generator (`services/ai/generators.ts`)
 * and the request builder both use it, and `node --test` loads it bare. The
 * calls that fetch the results are in `readiness.ts`.
 */

/** The fields of `GET /readiness/latest` this file reads. */
export interface ReadinessResultsLike {
  studentCount: number;
  concepts: { text: string; missed: number; answered: number }[];
}

/** At or below this share of the class missing a concept, it gets only a quick oral question. */
export const READINESS_WELL_KNOWN_SHARE = 0.15;

/** What the lesson plan request carries about the class (`priorReadiness`). */
export interface PriorReadiness {
  studentCount: number;
  concepts: { text: string; missed: number; answered: number }[];
}

/**
 * The class's results in the form the lesson plan takes, or undefined when
 * there is nothing to say: no paper, nobody marked yet, or no result that
 * matches a concept the plan will review.
 */
export function priorReadinessFor(
  latest: ReadinessResultsLike | null | undefined,
  priorConcepts: readonly string[],
): PriorReadiness | undefined {
  if (!latest || latest.studentCount <= 0) return undefined;
  const known = new Set(priorConcepts.map(c => c.trim()));
  const concepts = latest.concepts
    .filter(c => c.answered > 0 && known.has(c.text.trim()))
    .map(c => ({ text: c.text, missed: c.missed, answered: c.answered }));
  return concepts.length > 0 ? { studentCount: latest.studentCount, concepts } : undefined;
}

export function isWellKnown(c: { missed: number; answered: number }): boolean {
  return c.answered > 0 && c.missed / c.answered <= READINESS_WELL_KNOWN_SHARE;
}

/**
 * The review's order: concepts the class missed most first, then concepts the
 * check did not cover (in the book's order), then the well-known ones last.
 */
export function orderByReadiness(
  priorConcepts: readonly string[],
  readiness: PriorReadiness | undefined,
): { text: string; result?: { missed: number; answered: number } }[] {
  const byText = new Map((readiness?.concepts ?? []).map(c => [c.text.trim(), c]));
  const rows = priorConcepts.map((text, i) => ({ text, i, result: byText.get(text.trim()) }));
  const rank = (r: (typeof rows)[number]) =>
    !r.result ? 1 : isWellKnown(r.result) ? 2 : 0;
  const share = (r: (typeof rows)[number]) => (r.result ? r.result.missed / r.result.answered : 0);
  return rows
    .sort((a, b) => rank(a) - rank(b) || share(b) - share(a) || a.i - b.i)
    .map(({ text, result }) => (result ? { text, result: { missed: result.missed, answered: result.answered } } : { text }));
}
