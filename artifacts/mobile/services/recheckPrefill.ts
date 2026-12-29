/**
 * «تحقق للمجموعة» — what the new-exam screen takes from the remedial plan's button (pure; `new.tsx` cannot be loaded by
 * `node --test`). The plan passes `bookId` and `objectiveId` as route params; this decides whether they mean something
 * here and, if so, what to pre-fill. Anything that does not resolve returns null and the screen behaves exactly as it
 * did before: nothing is guessed, nothing is shown as an error. The teacher can change every field it sets.
 *
 * The check is class-wide: whoever the exam is attached to sits it. There is no group-only audience — that flow was
 * removed on purpose (docs/status-log.md «Removed 2026-10-13: the whole quick evaluation»).
 */
import type { Difficulty } from './evaluations.ts';

export interface RecheckPrefill {
  bookId: string;
  objectiveId: string;
  /** Index into the screen's question-count options: the smallest, since this is a quick check. */
  countIdx: 0;
  difficulty: Extract<Difficulty, 'standard'>;
  titleAr: string;
}

const MAX_TITLE = 100;
type Param = string | string[] | undefined;

export function resolveRecheckPrefill(
  books: readonly { bookId: string; evaluable: boolean }[],
  bookId: Param,
  objectiveId: Param,
  getObjectives: (bookId: string) => readonly { id: string; description: string; descriptionAr: string }[],
): RecheckPrefill | null {
  if (typeof bookId !== 'string' || typeof objectiveId !== 'string' || !bookId || !objectiveId) return null;
  const book = books.find(b => b.bookId === bookId);
  if (!book || !book.evaluable) return null;
  const objective = getObjectives(bookId).find(o => o.id === objectiveId);
  if (!objective) return null;
  const text = (objective.descriptionAr || objective.description || '').trim();
  return { bookId, objectiveId, countIdx: 0, difficulty: 'standard', titleAr: text.length > MAX_TITLE ? text.slice(0, MAX_TITLE).trimEnd() : text };
}
