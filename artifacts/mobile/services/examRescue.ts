/**
 * «أنقذ أخطاءك» — which lessons the review screen offers fresh practice on.
 *
 * `GET /student/exams/:id/review` names the lessons behind the questions the
 * student missed (`rescue`, a lesson id and a count each, most missed first).
 * This keeps the ones the Math Corner has exercises for, at most three, in the
 * API's order. A lesson with no exercises (any other subject) is dropped, never
 * swapped for a nearby one.
 *
 * Pure and a leaf: the lesson lookup is `resolveExerciseLesson`, passed in, so
 * this file loads without the knowledge base. Practice only: nothing here
 * writes a mark, feeds mastery or counts a streak.
 */

export interface RescueEntry {
  lessonId: string;
  missed: number;
}

export interface RescueCard extends RescueEntry {
  titleAr: string;
  titleEn: string;
}

export interface RescueLesson {
  id: string;
  titleAr: string;
  titleEn: string;
}

/** How many lessons the card offers. Three buttons are a choice; six are a to-do list. */
export const RESCUE_MAX = 3;

export function rescueCards(
  rescue: readonly RescueEntry[] | undefined,
  lookup: (lessonId: string) => RescueLesson | null,
): RescueCard[] {
  const out: RescueCard[] = [];
  const seen = new Set<string>();
  for (const entry of rescue ?? []) {
    if (out.length >= RESCUE_MAX) break;
    if (!(entry.missed > 0) || seen.has(entry.lessonId)) continue;
    const lesson = lookup(entry.lessonId);
    if (!lesson) continue;
    seen.add(entry.lessonId);
    out.push({ lessonId: entry.lessonId, missed: entry.missed, titleAr: lesson.titleAr, titleEn: lesson.titleEn });
  }
  return out;
}
