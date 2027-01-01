// artifacts/mobile/services/curriculumMatch.ts
/**
 * The facts behind the «مطابقة المنهج» card on a generated quiz or worksheet
 * (docs/superpowers/specs/2027-01-01-curriculum-match-design.md).
 *
 * What it does: counts. How many lessons a wide paper spans and how many of the lesson's key terms appear in the
 * text. (A book/bank count was removed on 2027-01-01: book questions carry no marker yet.)
 *
 * What it does not do: judge. It cannot tell whether a question's meaning matches the book, and it returns no score,
 * no percentage and no pass/fail: a "match" number on a maths paper (Latin symbols against Arabic terms) would call
 * good items weak, and a badge that says "verified" for something nobody verified is the mistake CLAUDE.md warns of.
 *
 * Free of react-native so `node --test` can load it.
 */
import { bareWords } from '@workspace/curriculum/glossary';

export type MatchQuestion = {
  text: string;
  options?: readonly string[];
  /** Set per question on a wide (unit/semester/book) paper. */
  lessonId?: string;
};

/** `lesson`: one lesson was picked. `wide`: a unit/semester/book. `none`: nothing was picked. */
export type MatchScope = 'lesson' | 'wide' | 'none';

export type CurriculumMatch = {
  scope: MatchScope;
  total: number;
  /** Distinct per-question lesson ids (meaningful for `wide`). */
  lessonCount: number;
  /** How many distinct key terms the lesson has, or null when it has none (the card then shows no term line). */
  termsTotal: number | null;
  /** Key terms (as given) that appear in the text, and those that do not. */
  touched: string[];
  untouched: string[];
};

/**
 * One spelling for both sides: Latin lower-cased, punctuation (including «؟» and «،») turned into spaces so a term
 * before a question mark still matches, Arabic via the glossary's normaliser, space-padded. Combining marks are kept
 * through the punctuation step because `bareWords` is what removes the harakat.
 */
function padded(text: string): string {
  return bareWords(text.toLowerCase().replace(/[^\p{L}\p{N}\p{M}\s]/gu, ' '));
}

export function buildCurriculumMatch(input: {
  questions: readonly MatchQuestion[];
  scope: MatchScope;
  terms: readonly string[];
}): CurriculumMatch {
  const { questions, scope } = input;

  // Each question text and each option is normalised on its own, so a term can only match inside one chunk:
  // words split across two questions (or a question and its option) never form a term.
  const chunks = questions.flatMap(x => [x.text, ...(x.options ?? [])]).map(padded);

  const seen = new Set<string>();
  const touched: string[] = [];
  const untouched: string[] = [];
  for (const term of input.terms) {
    const trimmed = term.trim();
    if (!trimmed) continue;
    const needle = padded(trimmed);
    if (needle.trim() === '' || seen.has(needle)) continue;
    seen.add(needle);
    (chunks.some(c => c.includes(needle)) ? touched : untouched).push(trimmed);
  }

  const lessonIds = new Set<string>();
  for (const x of questions) if (x.lessonId) lessonIds.add(x.lessonId);

  return {
    scope,
    total: questions.length,
    lessonCount: lessonIds.size,
    termsTotal: seen.size === 0 ? null : seen.size,
    touched,
    untouched,
  };
}

type QuestionLike = {
  text: string;
  options?: readonly string[];
  lessonId?: string;
};

const toMatch = (x: QuestionLike): MatchQuestion => ({
  text: x.text,
  options: x.options,
  lessonId: x.lessonId,
});

export function quizMatchQuestions(out: { questions: readonly QuestionLike[] }): MatchQuestion[] {
  return out.questions.map(toMatch);
}

export function worksheetMatchQuestions(out: {
  sections: readonly { questions: readonly QuestionLike[] }[];
}): MatchQuestion[] {
  return out.sections.flatMap(s => s.questions.map(toMatch));
}

/** Key terms to match for an output language: an English paper skips Arabic-script terms (they could never appear). */
export function termsForOutput(terms: readonly string[], lang: 'ar' | 'en'): string[] {
  return lang === 'en' ? terms.filter(t => !/[\u0600-\u06FF]/.test(t)) : [...terms];
}

export type MatchLineKey = 'lesson' | 'wide' | 'scope' | 'none' | 'sample' | 'terms';

/**
 * The card's lines in order: the scope line, the offline-sample line, then the terms line, so a sample warning is in
 * the collapsed view whenever it applies. A wide paper whose questions carry no lesson ids (lessonCount 0) shows its
 * scope label instead of "lessons: 0".
 */
export function matchLineKeys(match: CurriculumMatch, opts: { label: string | null; sample: boolean }): MatchLineKey[] {
  const out: MatchLineKey[] = [];
  if (match.scope === 'lesson' && opts.label) out.push('lesson');
  else if (match.scope === 'wide' && match.lessonCount > 0) out.push('wide');
  else if (match.scope === 'wide' && opts.label) out.push('scope');
  else out.push('none');
  if (opts.sample) out.push('sample');
  if (match.termsTotal !== null) out.push('terms');
  return out;
}
