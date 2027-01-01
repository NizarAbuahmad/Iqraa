/**
 * Turns one lesson's transcribed questions into pack questions. Pure; the file
 * reading and writing is `scripts/build-science-book-packs.ts`.
 */
import type { BookQuestion } from './bookLessons.ts';

export interface SourceQuestion extends Omit<BookQuestion, 'visual' | 'cite'> {
  /** Why the transcriber doubts the key. Such an item never ships. */
  suspect?: string;
}

export type DropReason = 'no answer' | 'suspect' | 'no options' | 'answer is not an option' | 'repeated stem' | 'points elsewhere';

const TRUE_FALSE = ['صح', 'خطأ'];
/** «أ. » «ب- » «ج) » in front of a choice the guide cites by letter. */
const LABEL = /^\s*\(?[أابجدهـa-dA-D]\s*[.)\-–ـ]\s*/;
const bare = (s: string) => s.replace(/[\s.،؛:؟?!]+$/u, '').trim();

/** A figure, a table of values or an earlier item that the question does not carry with it. */
const ELSEWHERE = [
  /(?:كما|التي|الذي) في الشكل|في الشكل (?:المجاور|الآتي|\()/,
  /(?:النص|الشكل|الجدول|المخطط|الرسم|الصورة)(?: \([0-9]+\))? المجاور/,
  /باستخدام الجدول \(/,
  /(?:المركبات|الذرات|العلاقات|الخطوات الثلاث|معادلات الحركة الثلاث) السابقة/,
  /في الخطوتين \(/,
];
export const pointsElsewhere = (stem: string): boolean => ELSEWHERE.some(r => r.test(stem));

function optionFor(answer: string, options: readonly string[]): string | undefined {
  const forms = [answer, answer.replace(LABEL, '')].map(bare);
  for (const form of forms) {
    const hit = options.find(o => bare(o) === form);
    if (hit !== undefined) return hit;
  }
  return undefined;
}

/**
 * A left-to-right mark where an Arabic line would otherwise move part of a chemical symbol to the wrong side:
 * after a charge («Na⁺‎» printed «⁺Na») and before a leading atomic number («₉F»).
 */
export const markAtoms = (s: string): string =>
  s.replace(/(?<![A-Za-z)\]₀-₉\u200E])(?=[₀-₉]+[A-Z])/g, '\u200E').replace(/(?<=[A-Za-z)\]₀-₉⁰¹²³⁴-⁹])([⁺⁻])(?![⁰¹²³⁴-⁹A-Za-z\u200E])/g, '$1\u200E')
    // Without this, the marks turn a list «₁₁Na ، ₁₂Mg» into one left-to-right run.
    .replace(/،(?=\s*\u200E)/g, '،\u200F');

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
    if (pointsElsewhere(s.stem)) { drop('points elsewhere'); continue; }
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
      id: s.id, type: s.type, stem: markAtoms(s.stem.trim()),
      ...(options?.length ? { options: options.map(markAtoms) } : {}),
      answer: markAtoms(answer), goals: s.goals ?? [], page: s.page, part: s.part,
      ...(s.book === 'exercise' ? { book: s.book } : {}),
    });
  }
  return { questions, dropped };
}
