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

/** Cut at the last space before the limit so a title never ends mid-word; a text with no space is cut hard. */
function cutTitle(text: string): string {
  if (text.length <= MAX_TITLE) return text;
  const head = text.slice(0, MAX_TITLE);
  // The cut is clean already when the next character is a space.
  const at = text[MAX_TITLE] === ' ' ? MAX_TITLE : head.lastIndexOf(' ');
  return (at > 0 ? head.slice(0, at) : head).trimEnd();
}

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
  return { bookId, objectiveId, countIdx: 0, difficulty: 'standard', titleAr: cutTitle(text) };
}

/**
 * The lesson row's tick: «all» only when every one of the lesson's objectives is selected, «some» for a part. A re-check
 * selects ONE objective of a lesson, which must not read as the whole lesson (nor widen to it on its own).
 */
export function lessonTickState(ids: readonly string[], selected: ReadonlySet<string>): 'none' | 'some' | 'all' {
  if (ids.length === 0) return 'none';
  const n = ids.filter(id => selected.has(id)).length;
  return n === 0 ? 'none' : n === ids.length ? 'all' : 'some';
}

/**
 * The book effect clears the ticks on every book change; this says what to tick instead, once. `next` is what the caller
 * keeps afterwards: always null, so a later book change ticks nothing.
 */
export function takePrefillTicks(
  pending: RecheckPrefill | null,
  bookId: string | null,
): { ticks: string[]; next: null } {
  return { ticks: pending && bookId !== null && pending.bookId === bookId ? [pending.objectiveId] : [], next: null };
}

/** A prefilled title that the teacher did not touch goes when they switch to another book; anything typed stays. */
export function titleAfterBookChange(title: string, applied: RecheckPrefill | null, newBookId: string | null): string {
  return applied && title === applied.titleAr && newBookId !== applied.bookId ? '' : title;
}

/**
 * Whether the picker must show every book for the prefilled one to be on the list: the teacher's scope narrows the list
 * (some books in it, not all) and this book is outside it. Mirrors `narrowed` / `myBooks` in `new.tsx`.
 */
export function prefillNeedsAllBooks(
  books: readonly { bookId: string }[],
  bookId: string,
  inScope: (bookId: string) => boolean,
): boolean {
  const mine = books.filter(b => inScope(b.bookId)).length;
  const narrowed = mine > 0 && mine < books.length;
  return narrowed && !inScope(bookId);
}

/** The first `max` selected objectives' texts (Arabic when asked and present), and how many more there are. */
export function selectedObjectiveTexts(
  objectives: readonly { id: string; description: string; descriptionAr: string }[],
  selected: ReadonlySet<string>,
  lang: 'ar' | 'en',
  max = 2,
): { texts: string[]; more: number } {
  const picked = objectives.filter(o => selected.has(o.id));
  const text = (o: { description: string; descriptionAr: string }) => (lang === 'ar' ? o.descriptionAr || o.description : o.description);
  return { texts: picked.slice(0, max).map(text), more: Math.max(0, picked.length - max) };
}
