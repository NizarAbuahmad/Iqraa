/**
 * Turns one lesson's transcribed questions into pack questions. Pure; the file
 * reading and writing is `scripts/build-science-book-packs.ts`.
 */
import type { BookQuestion } from './bookLessons.ts';

export interface SourceQuestion extends Omit<BookQuestion, 'visual' | 'cite'> {
  /** Why the transcriber doubts the key. Such an item never ships. */
  suspect?: string;
}

export type DropReason = 'no answer' | 'suspect' | 'no options' | 'answer is not an option' | 'repeated stem';

const TRUE_FALSE = ['صح', 'خطأ'];
/** «أ. » «ب- » «ج) » in front of a choice the guide cites by letter. */
const LABEL = /^\s*\(?[أابجدهـa-dA-D]\s*[.)\-–ـ]\s*/;
const bare = (s: string) => s.replace(/[\s.،؛:؟?!]+$/u, '').trim();

function optionFor(answer: string, options: readonly string[]): string | undefined {
  const forms = [answer, answer.replace(LABEL, '')].map(bare);
  for (const form of forms) {
    const hit = options.find(o => bare(o) === form);
    if (hit !== undefined) return hit;
  }
  return undefined;
}

export function convertQuestions(source: readonly SourceQuestion[]): {
  questions: BookQuestion[];
  dropped: { id: string; reason: DropReason }[];
} {
  const questions: BookQuestion[] = [];
  const dropped: { id: string; reason: DropReason }[] = [];
  const seen = new Set<string>();
  for (const s of source) {
    const drop = (reason: DropReason) => dropped.push({ id: s.id, reason });
    if (!s.answer?.trim()) { drop('no answer'); continue; }
    if (s.suspect) { drop('suspect'); continue; }
    const options = s.type === 'true_false' ? TRUE_FALSE : s.options;
    let answer = s.answer.trim();
    if (s.type === 'multiple_choice' && !options?.length) { drop('no options'); continue; }
    if (options?.length) {
      const hit = optionFor(answer, options);
      if (hit === undefined) { drop('answer is not an option'); continue; }
      answer = hit;
    }
    // The same words with other options is another question.
    const key = JSON.stringify([bare(s.stem).replace(/\s+/g, ' '), options ?? null]);
    if (seen.has(key)) { drop('repeated stem'); continue; }
    seen.add(key);
    questions.push({
      id: s.id, type: s.type, stem: s.stem.trim(),
      ...(options?.length ? { options: [...options] } : {}),
      answer, goals: s.goals ?? [], page: s.page, part: s.part,
      ...(s.book === 'exercise' ? { book: s.book } : {}),
    });
  }
  return { questions, dropped };
}
