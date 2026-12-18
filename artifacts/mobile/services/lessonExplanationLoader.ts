/**
 * The remembering half of `lessonExplanation.ts`, split out so it runs under
 * bare `node --test` (the file that holds `apiJson` cannot be loaded there).
 *
 * Two things are remembered, both per lesson and language:
 *  - a FOUND explanation, for the life of the loader (approved lesson content,
 *    the same for every student). A lesson that was «قريبًا» is asked again.
 *  - the request that is IN FLIGHT. The lesson page mounts two buttons that
 *    each ask for the same explanation, and the server counts every serve
 *    (`times_served`), so concurrent callers share one request. The entry goes
 *    when the request settles, success or failure: a failure is never kept, so
 *    the next call asks again.
 */
import { isNotAvailable } from './lessonExplanationErrors.ts';
import type { LessonTeachingOutput } from './ai/AIService.ts';

export type LessonExplanation = { content: LessonTeachingOutput; variantId: string };

export type ExplanationResult =
  | { status: 'ok'; explanation: LessonExplanation }
  | { status: 'unavailable' };

export function createExplanationLoader(fetchOne: (lessonId: string, lang: 'ar' | 'en') => Promise<LessonExplanation>) {
  const cache = new Map<string, LessonExplanation>();
  const inflight = new Map<string, Promise<ExplanationResult>>();

  async function request(key: string, lessonId: string, lang: 'ar' | 'en'): Promise<ExplanationResult> {
    try {
      const explanation = await fetchOne(lessonId, lang);
      cache.set(key, explanation);
      return { status: 'ok', explanation };
    } catch (e) {
      // The server's `not_available` 404 means "nothing approved for this lesson
      // yet", which is an answer, not a failure. Anything else — including a 404
      // without that code, as from an API revision with no such route — is a
      // failure and rejects.
      if (isNotAvailable(e)) return { status: 'unavailable' };
      throw e;
    }
  }

  return {
    get(lessonId: string, lang: 'ar' | 'en'): Promise<ExplanationResult> {
      const key = `${lessonId}:${lang}`;
      const hit = cache.get(key);
      if (hit) return Promise.resolve({ status: 'ok', explanation: hit });
      const pending = inflight.get(key);
      if (pending) return pending;
      const started = request(key, lessonId, lang).finally(() => { inflight.delete(key); });
      inflight.set(key, started);
      return started;
    },
    clear(): void {
      cache.clear();
      inflight.clear();
    },
  };
}
