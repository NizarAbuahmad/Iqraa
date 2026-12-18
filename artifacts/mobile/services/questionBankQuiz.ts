/**
 * Turns question-bank rows into an ordinary quiz paper.
 *
 * Only the four quiz types convert, and only when the key is unambiguous: a quiz
 * question carries one `correctAnswer` string, so a multi-select, a two-blank
 * template or a row with no usable key is skipped with a reason instead of
 * being guessed at. A converted question carries NO provenance flag (the offline
 * bank's marker means something else) and no lesson fields; the paper is a plain
 * saved quiz.
 *
 * Pure on purpose: no React Native, no API client, so `node --test` can load it.
 */
import type { Figure } from '@workspace/figure';
import { QUIZ_TYPE_ORDER } from '@workspace/exam-paper';
import type { QuizOutput, QuizQuestion } from './ai/AIService.ts';
import type { BankQuestion } from './questionBank.ts';
import { countBlanks, showBlanks } from './evaluationBlanks.ts';

export type QuizSkipReason = 'type' | 'multi_select' | 'options' | 'key' | 'blanks' | 'text' | 'marks';
export interface QuizSkip {
  id: string;
  reason: QuizSkipReason;
}
export interface BankQuiz {
  quiz: QuizOutput | null;
  skipped: QuizSkip[];
  eligible: number;
}

const SKIP_ORDER: readonly QuizSkipReason[] = ['type', 'multi_select', 'options', 'key', 'blanks', 'text', 'marks'];

function str(v: unknown): string {
  return typeof v === 'string' ? v.trim() : '';
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

type Core = Pick<QuizQuestion, 'type' | 'text' | 'correctAnswer'> & { options?: string[] };

function convertBody(row: BankQuestion, lang: 'ar' | 'en'): Core | QuizSkipReason {
  const body = isRecord(row.body) ? row.body : {};
  const key = isRecord(row.expectedAnswer) ? row.expectedAnswer : {};
  switch (row.type) {
    case 'multiple_choice': {
      if (body['multiSelect'] === true) return 'multi_select';
      const raw = Array.isArray(body['options']) ? body['options'] : [];
      const options: { id: string; text: string }[] = [];
      for (const o of raw) {
        if (!isRecord(o)) continue;
        const text = str(o['text']);
        if (!text) continue;
        // An option with no id could never be matched by the key (and '' must not match an '' in optionIds).
        const id = typeof o['id'] === 'string' ? o['id'] : '';
        if (!id) return 'options';
        options.push({ id, text });
      }
      if (options.length < 2 || new Set(options.map(o => o.text)).size !== options.length) return 'options';
      const ids = Array.isArray(key['optionIds']) ? key['optionIds'] : [];
      const correct = options.filter(o => ids.includes(o.id));
      if (correct.length !== 1) return 'key';
      const text = str(body['stem']);
      if (!text) return 'text';
      return { type: 'multiple_choice', text, options: options.map(o => o.text), correctAnswer: correct[0]!.text };
    }
    case 'true_false': {
      const text = str(body['statement']);
      if (!text) return 'text';
      if (typeof key['value'] !== 'boolean') return 'key';
      const pair = lang === 'ar' ? ['صح', 'خطأ'] : ['True', 'False'];
      return { type: 'true_false', text, options: pair, correctAnswer: key['value'] ? pair[0]! : pair[1]! };
    }
    case 'fill_blank': {
      const template = typeof body['template'] === 'string' ? body['template'] : '';
      if (countBlanks(template) !== 1) return 'blanks';
      const blanks = Array.isArray(key['blanks']) ? key['blanks'] : [];
      const first = isRecord(blanks[0]) ? blanks[0] : {};
      const accept = Array.isArray(first['accept']) ? first['accept'] : [];
      const answer = str(accept[0]);
      if (!answer) return 'key';
      return { type: 'fill_blank', text: showBlanks(template), correctAnswer: answer };
    }
    case 'short_answer': {
      const text = str(body['prompt']);
      if (!text) return 'text';
      const answer = str(key['modelAnswer']);
      if (!answer) return 'key';
      return { type: 'short_answer', text, correctAnswer: answer };
    }
    default:
      return 'type';
  }
}

/** One bank row as a quiz question (`id` is '' until `bankRowsToQuiz` numbers it), or why it cannot be one. */
export function quizQuestionFromBank(row: BankQuestion, lang: 'ar' | 'en'): QuizQuestion | QuizSkipReason {
  const core = convertBody(row, lang);
  if (typeof core === 'string') return core;
  if (typeof row.marks !== 'number' || !Number.isFinite(row.marks) || row.marks <= 0) return 'marks';
  const q: QuizQuestion = { id: '', ...core, points: row.marks, explanation: '' };
  const visual = isRecord(row.body) ? row.body['visual'] : undefined;
  // Already in the figure gate's canonical form; the row's body is untyped JSON, so this one cast is the boundary.
  if (isRecord(visual)) q.visual = visual as unknown as Figure;
  return q;
}

export function quizDurationMinutes(questionCount: number): number {
  return Math.max(10, Math.ceil((questionCount * 2) / 5) * 5);
}

export function bankRowsToQuiz(rows: readonly BankQuestion[], opts: { lang: 'ar' | 'en'; title: string }): BankQuiz {
  const converted: QuizQuestion[] = [];
  const skipped: QuizSkip[] = [];
  for (const row of rows) {
    const q = quizQuestionFromBank(row, opts.lang);
    if (typeof q === 'string') skipped.push({ id: row.id, reason: q });
    else converted.push(q);
  }
  if (converted.length === 0) return { quiz: null, skipped, eligible: 0 };
  const rank = (t: QuizQuestion['type']) => QUIZ_TYPE_ORDER.indexOf(t);
  // Array.prototype.sort is stable: original order survives within a type.
  const questions = [...converted]
    .sort((a, b) => rank(a.type) - rank(b.type))
    .map((q, i) => ({ ...q, id: `bq-${i + 1}` }));
  const quiz: QuizOutput = {
    title: opts.title,
    duration: quizDurationMinutes(questions.length),
    totalPoints: questions.reduce((s, q) => s + q.points, 0),
    questions,
  };
  return { quiz, skipped, eligible: questions.length };
}

export function dominantSkipReason(skipped: readonly QuizSkip[]): QuizSkipReason | null {
  if (skipped.length === 0) return null;
  let best: QuizSkipReason | null = null;
  let bestN = 0;
  for (const reason of SKIP_ORDER) {
    const n = skipped.filter(s => s.reason === reason).length;
    if (n > bestN) {
      best = reason;
      bestN = n;
    }
  }
  return best;
}

/** The one reason every skipped row shares, or null when they differ (or none were skipped). */
export function uniformSkipReason(skipped: readonly QuizSkip[]): QuizSkipReason | null {
  const first = skipped[0];
  if (!first) return null;
  return skipped.every(s => s.reason === first.reason) ? first.reason : null;
}

const ARABIC = /[\u0600-\u06FF]/;

/** The text a row's question is made of, by the same field the converter reads for its type. */
function mainText(row: BankQuestion): string {
  const body = isRecord(row.body) ? row.body : {};
  const field = { multiple_choice: 'stem', true_false: 'statement', fill_blank: 'template', short_answer: 'prompt' }[row.type as string] ?? 'stem';
  return str(body[field]) || str(body['stem']) || str(body['prompt']) || str(body['statement']) || str(body['template']);
}

/**
 * Which true/false pair a paper made from bank rows should carry. The maths and chemistry bank is Arabic,
 * so an English-UI teacher's rows may be Arabic while the paper's own language (what the quiz screen computes
 * from the subject, and what is saved) stays `fallback`. A row votes only if its main text holds a word of
 * two or more letters; pure notation (`2^3 = 8`, `f(x)=x^2`) abstains. 'ar' when at least half of the voters
 * hold Arabic script, else 'en'; with no voter (or no rows) it is `fallback`.
 */
export function quizLanguageForRows(rows: readonly BankQuestion[], fallback: 'ar' | 'en'): 'ar' | 'en' {
  const voters = rows.map(mainText).filter(text => /\p{L}{2,}/u.test(text));
  if (voters.length === 0) return fallback;
  const arabic = voters.filter(text => ARABIC.test(text)).length;
  return arabic * 2 >= voters.length ? 'ar' : 'en';
}
