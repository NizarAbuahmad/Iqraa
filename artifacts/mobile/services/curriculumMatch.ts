// artifacts/mobile/services/curriculumMatch.ts
/**
 * The facts behind the «مطابقة المنهج» card on a generated quiz or worksheet
 * (docs/superpowers/specs/2027-01-01-curriculum-match-design.md).
 *
 * What it does: counts. How many questions came from the book or the bank, how many lessons a wide paper
 * spans, and how many of the lesson's key terms appear in the text.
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
  /** A question a person wrote or checked (the bank or a book item). */
  fromBank?: boolean;
  /** Set per question on a wide (unit/semester/book) paper. */
  lessonId?: string;
};

/** `lesson`: one lesson was picked. `wide`: a unit/semester/book. `none`: nothing was picked. */
export type MatchScope = 'lesson' | 'wide' | 'none';

export type CurriculumMatch = {
  scope: MatchScope;
  total: number;
  bankCount: number;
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
    bankCount: questions.filter(x => x.fromBank).length,
    lessonCount: lessonIds.size,
    termsTotal: seen.size === 0 ? null : seen.size,
    touched,
    untouched,
  };
}

type QuestionLike = {
  text: string;
  options?: readonly string[];
  fromBank?: boolean;
  lessonId?: string;
};

const toMatch = (x: QuestionLike): MatchQuestion => ({
  text: x.text,
  options: x.options,
  fromBank: x.fromBank,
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
