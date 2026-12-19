/**
 * The other direction of `questionBankQuiz.ts` / `questionBankWorksheet.ts`: a question on a generated quiz or
 * worksheet as the `question` object the bank's write route reads (`rebuildQuestion`), or why it cannot be one.
 *
 * Only the four paper types that have an unambiguous key convert. The result holds exactly five keys; it never
 * names how the key was established or where the question came from (the server stores a paper's question as
 * unchecked and decides all of that itself). Maths stays latin here: the text is passed through as the paper holds it.
 *
 * Pure on purpose: no React Native, no API client, so `node --test` can load it.
 */
import type { QuizQuestion, WorksheetQuestion } from './ai/AIService.ts';
import type { BankType } from './questionBank.ts';

export type PaperSkipReason = 'type' | 'figure' | 'from_bank' | 'scaffold' | 'other_lesson' | 'options' | 'key' | 'blanks' | 'text' | 'marks';

export interface PaperQuestionInput {
  kind: 'quiz' | 'worksheet';
  /** The screen's own object. */
  question: QuizQuestion | WorksheetQuestion;
  /** The screen's difficulty picker value. */
  tier: 'easy' | 'medium' | 'hard';
  /**
   * A worksheet question does not carry its type; its section does. A screen that has the section passes the
   * section's `type` here. Without it the type is read from the question's shape (options, answer space, blanks).
   */
  sectionType?: string;
  /**
   * A worksheet's answer, read from the paper's answer key by the question's real position (`worksheetPaperInputs`).
   * A worksheet question carries no reliable `answer` of its own (a live paper keeps the key only in `answerKey`, and
   * a teacher's correction lands there too), so the converter reads ONLY this for a worksheet. Ignored for a quiz,
   * whose question holds its own `correctAnswer`.
   */
  answer?: string;
  /** The question sits in the prior-knowledge review, which belongs to an earlier lesson than the one it is saved under. */
  priorReview?: boolean;
  /**
   * Set by a screen that built the paper from the bank itself (2d worksheets carry no marker, and none may be
   * added to a saved paper). A quiz from the bank is recognised by its `bq-N` ids instead.
   */
  fromBankPaper?: boolean;
}

export interface BankSaveQuestion {
  type: BankType;
  body: Record<string, unknown>;
  expectedAnswer: Record<string, unknown>;
  difficulty: 'basic' | 'standard' | 'advanced';
  marks: number;
}

const MAX_MARKS = 20;
// The server refuses longer text outright (rebuild.ts); skipping here keeps one long question from costing a request.
const MAX_TEXT = 4000;
const MAX_OPTION = 500;
// Mirrors the server's rebuild.ts: an answer, key concept or accepted blank answer longer than this is refused, and so
// is a list of more options than this.
const MAX_ITEM_TEXT = 500;
const MAX_STRUCT = 12;
const TIER: Record<PaperQuestionInput['tier'], BankSaveQuestion['difficulty']> = {
  easy: 'basic',
  medium: 'standard',
  hard: 'advanced',
};
const PAIRS = [
  { yes: 'صح', no: 'خطأ' },
  { yes: 'True', no: 'False' },
] as const;

// What `generateWorksheet` appends under a written answer («\n\nالإجابة:\n____\n____»), and the bare
// «الإجابة: ____» line a maths fill-in item already ends with. Both are space for the student, not question.
const APPENDED_SPACE = /\n\s*(?:الإجابة|Answer):\s*\n\s*_{3,}\s*\n\s*_{3,}\s*$/;
const ANSWER_LINE = /\s*(?:الإجابة|Answer):\s*_{3,}\s*$/;
const BLANK_RUN = /_{3,}/g;

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

/** The text with the generator's answer space removed, and whether there was any. */
function withoutAnswerSpace(text: string): { text: string; had: boolean } {
  const a = text.replace(APPENDED_SPACE, '');
  if (a !== text) return { text: a.trim(), had: true };
  const b = text.replace(ANSWER_LINE, '');
  if (b !== text) return { text: b.trim(), had: true };
  return { text: text.trim(), had: false };
}

type Core = { type: BankType; body: Record<string, unknown>; expectedAnswer: Record<string, unknown> };

const NUMBERED_BLANK = /^\s*[0-9٠-٩]+\s*[).]\s*_{3,}\s*$/;
const NUMBERED_LINE = /^\s*[0-9٠-٩]+\s*[).]\s*\S/;
const COMPLETE_MARKER = /^\s*(?:أكمل الحل|Complete the solution)\s*[:：]?\s*$/i;

/**
 * A half-solved question: the problem, some steps already written, numbered blanks for the rest («أكمل الحل:»).
 * Its prompt is a scaffold for one class, and the answer key holds only the final result, so it is no bank question.
 * A numbered blank counts when the line before it is a numbered step, or a «Complete the solution» line came earlier.
 */
function isScaffold(text: string): boolean {
  const lines = text.split('\n').filter(l => l.trim());
  let marker = false;
  for (let i = 0; i < lines.length; i += 1) {
    if (COMPLETE_MARKER.test(lines[i]!)) marker = true;
    if (NUMBERED_BLANK.test(lines[i]!) && (marker || (i > 0 && NUMBERED_LINE.test(lines[i - 1]!)))) return true;
  }
  return false;
}

function inferType(q: QuizQuestion | WorksheetQuestion, input: PaperQuestionInput): string {
  if (input.kind === 'quiz') return (q as QuizQuestion).type;
  if (input.sectionType) return input.sectionType;
  const options = Array.isArray(q.options) ? q.options.map(str) : [];
  if (options.length === 2 && PAIRS.some(p => p.yes === options[0] && p.no === options[1])) return 'true_false';
  if (options.length > 0) return 'multiple_choice';
  const text = str(q.text);
  if (withoutAnswerSpace(text).had) return 'short_answer';
  return (text.match(BLANK_RUN)?.length ?? 0) > 0 ? 'fill_blank' : 'short_answer';
}

function convertCore(q: QuizQuestion | WorksheetQuestion, type: string, answerRaw: unknown): Core | PaperSkipReason {
  const answer = str(answerRaw);
  const rawText = str(q.text);
  switch (type) {
    case 'multiple_choice': {
      const options = (Array.isArray(q.options) ? q.options : []).map(str);
      if (options.some(o => !o) || options.length < 3 || options.length > MAX_STRUCT || new Set(options).size !== options.length) return 'options';
      const hit = options.filter(o => o === answer);
      if (!answer || hit.length !== 1) return 'key';
      if (!rawText || rawText.length > MAX_TEXT || options.some(o => o.length > MAX_OPTION)) return 'text';
      const list = options.map((text, i) => ({ id: `o${i + 1}`, text }));
      return {
        type: 'multiple_choice',
        body: { stem: rawText, options: list },
        expectedAnswer: { optionIds: [list.find(o => o.text === answer)!.id] },
      };
    }
    case 'true_false': {
      if (!rawText || rawText.length > MAX_TEXT) return 'text';
      const pair = PAIRS.find(p => p.yes === answer || p.no === answer);
      if (!pair) return 'key';
      return { type: 'true_false', body: { statement: rawText }, expectedAnswer: { value: answer === pair.yes } };
    }
    case 'fill_blank': {
      const runs = rawText.match(BLANK_RUN)?.length ?? 0;
      if (runs !== 1) return 'blanks';
      const template = rawText.replace(BLANK_RUN, '{{1}}');
      if (template === '{{1}}' || template.length > MAX_TEXT) return 'text';
      if (!answer) return 'key';
      if (answer.length > MAX_ITEM_TEXT) return 'text';
      return {
        type: 'fill_blank',
        body: { template },
        expectedAnswer: { blanks: [{ accept: [answer] }] },
      };
    }
    case 'short_answer': {
      const prompt = withoutAnswerSpace(rawText).text;
      if (!prompt || prompt.length > MAX_TEXT) return 'text';
      if (!answer) return 'key';
      if (answer.length > MAX_ITEM_TEXT) return 'text';
      // The server's open-response check needs key concepts to grade meaning against; the answer is the only one a paper has.
      return { type: 'short_answer', body: { prompt }, expectedAnswer: { modelAnswer: answer, keyConcepts: [answer] } };
    }
    default:
      return 'type';
  }
}

export function bankQuestionFromPaper(input: PaperQuestionInput): BankSaveQuestion | PaperSkipReason {
  const q = input.question;
  const type = inferType(q, input);
  if (!['multiple_choice', 'true_false', 'fill_blank', 'short_answer'].includes(type)) return 'type';
  if (input.fromBankPaper || (input.kind === 'quiz' && /^bq-\d+$/.test((q as QuizQuestion).id ?? ''))) return 'from_bank';
  const loose = q as unknown as Record<string, unknown>;
  if (isRecord(loose['visual']) || isRecord(loose['figure'])) return 'figure';
  if (input.priorReview) return 'other_lesson';
  if (isScaffold(str(q.text))) return 'scaffold';
  // A worksheet's key is the one its screen read from the answer key; its own `answer` field is not trusted.
  const answer = input.kind === 'quiz' ? (q as QuizQuestion).correctAnswer : input.answer;
  const core = convertCore(q, type, answer);
  if (typeof core === 'string') return core;
  const marks = typeof q.points === 'number' && Number.isFinite(q.points) ? Math.round(q.points * 100) / 100 : NaN;
  if (!(marks > 0) || marks > MAX_MARKS) return 'marks';
  return { type: core.type, body: core.body, expectedAnswer: core.expectedAnswer, difficulty: TIER[input.tier], marks };
}

export function bankQuestionsFromPaper(inputs: readonly PaperQuestionInput[]): {
  questions: { index: number; question: BankSaveQuestion }[];
  skipped: { index: number; reason: PaperSkipReason }[];
} {
  const questions: { index: number; question: BankSaveQuestion }[] = [];
  const skipped: { index: number; reason: PaperSkipReason }[] = [];
  inputs.forEach((input, index) => {
    const out = bankQuestionFromPaper(input);
    if (typeof out === 'string') skipped.push({ index, reason: out });
    else questions.push({ index, question: out });
  });
  return { questions, skipped };
}
