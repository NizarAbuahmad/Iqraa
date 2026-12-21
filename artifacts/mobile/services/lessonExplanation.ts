/**
 * The student's call for a lesson explanation. Not unit-tested: it is a thin
 * wrapper over `apiJson`, which cannot be loaded under bare `node --test`.
 * What it remembers is `lessonExplanationLoader.ts` (tested); which cards to
 * draw is `lessonExplanationCards.ts`.
 *
 * Goes through `apiJson` (the signed-in session), unlike the exam link in
 * `studentExam.ts`: this is an account route, and the server requires the
 * student role.
 */
import { apiJson } from './apiClient.ts';
import { chunkIds } from './lessonSummaryList.ts';
import { createExplanationLoader, type ExplanationResult, type LessonExplanation } from './lessonExplanationLoader.ts';

export type { ExplanationResult, LessonExplanation };

// For the lifetime of the module — until the app is reloaded or
// `clearLessonExplanationCache()` is called; sign-out does not clear it. The
// lesson page checks availability and the screen then asks for the same
// content; only a found explanation is remembered, so a lesson that was
// «قريبًا» is asked again the next time it is opened. What is cached is
// approved lesson content, the same for every student, not anything about the
// signed-in account. Concurrent callers for one lesson share a single request
// (see `lessonExplanationLoader.ts`).
const loader = createExplanationLoader((lessonId, lang) =>
  apiJson<LessonExplanation>(
    `/student/lesson-explanation/${encodeURIComponent(lessonId)}?language=${lang === 'ar' ? 'arabic' : 'english'}`,
  ),
);

/** Forget every remembered explanation. Nothing calls it yet. */
export function clearLessonExplanationCache(): void {
  loader.clear();
}

export function getLessonExplanation(lessonId: string, lang: 'ar' | 'en'): Promise<ExplanationResult> {
  return loader.get(lessonId, lang);
}

/** Queues a report for an admin. Does not remove the explanation for anyone. */
export async function reportLessonExplanation(variantId: string): Promise<void> {
  await apiJson<{ reported: boolean }>(
    `/student/lesson-explanation/${encodeURIComponent(variantId)}/report`,
    { method: 'POST' },
  );
}

/**
 * Which of these lessons have an approved explanation, in parts of 100 (the
 * server's cap). Only used by the summaries list; a rejected part rejects the
 * whole call so the list can offer a retry rather than show a half-true list.
 */
export async function getAvailableLessonIds(lessonIds: readonly string[], lang: 'ar' | 'en'): Promise<Set<string>> {
  // All parts at once; any rejected part rejects the whole call (Promise.all),
  // and the parts are read back in order, so the result does not depend on
  // which request finished first.
  const parts = await Promise.all(chunkIds(lessonIds).map(part =>
    apiJson<{ available: string[] }>(
      `/student/lesson-explanation?lessonIds=${part.map(encodeURIComponent).join(',')}&language=${lang === 'ar' ? 'arabic' : 'english'}`,
    ),
  ));
  const found = new Set<string>();
  for (const res of parts) for (const id of res.available) found.add(id);
  return found;
}
