/**
 * What the «احفظ أسئلة الورقة في بنكي» action needs besides the converter: the paper's questions as converter inputs,
 * the sequential save with its counts, and which message those counts earn. Pure (no React Native, no API client:
 * the save call is passed in) so `node --test` can load it.
 *
 * Nothing here says a saved question was checked. The server stores a paper's question as unchecked, and the
 * messages only say it is now in the teacher's bank.
 */
import type { QuizQuestion, WorksheetOutput } from './ai/AIService.ts';
import type { BankSaveQuestion, PaperQuestionInput, PaperSkipReason } from './questionBankFromPaper.ts';
import { QuestionBankError } from './questionBankApi.ts';
import { answerFor } from './worksheetEdits.ts';

type Tier = PaperQuestionInput['tier'];

/** The picker's difficulty value as the bank's tier; the quiz's «متنوع» has no single tier and is standard. */
export function paperTier(difficulty: string): Tier {
  return difficulty === 'easy' || difficulty === 'hard' ? difficulty : 'medium';
}

export function quizPaperInputs(questions: readonly QuizQuestion[], tier: Tier): PaperQuestionInput[] {
  return questions.map(question => ({ kind: 'quiz' as const, question, tier }));
}

/** Skip reasons that hide a question's own button: the bank cannot hold it however the teacher edits it. */
export const ONE_HIDDEN_REASONS: readonly PaperSkipReason[] = ['type', 'figure', 'scaffold', 'other_lesson'];

/** The prior-knowledge review section (offline «مراجعة سابقة» / "Prior knowledge review"; the live prompt asks for the same title). */
const PRIOR_REVIEW_TITLE = /مراجعة سابقة|prior[\s-]*knowledge review/i;

/**
 * One worksheet question as converter input, by its REAL position (`si` section, `qi` question) on the paper. The
 * answer is the answer key's entry at that flat position (a live paper keeps its key only there, and a teacher's
 * correction lands there), never the question's own `answer`. Build a lone question's input from the whole paper and
 * its real indexes, never from a one-question copy: the copy keeps the full answer key and shifts every position.
 *
 * The question's type comes from its section. A mixed or word-problem section says nothing about one question, so
 * that question is read from its own shape; a structured question (match, order…) names its own kind so the
 * converter skips it instead of reading its plain-text twin as a written answer. The prior-knowledge review's
 * questions belong to an earlier lesson and are marked so.
 */
export function worksheetQuestionInput(sheet: WorksheetOutput, si: number, qi: number, tier: Tier, fromBankPaper: boolean): PaperQuestionInput {
  const section = sheet.sections[si]!;
  const question = section.questions[qi]!;
  const sectionType = question.format
    ? question.format.kind
    : section.type === 'mixed' || section.type === 'word_problem' ? undefined : section.type;
  return {
    kind: 'worksheet',
    question,
    tier,
    sectionType,
    fromBankPaper,
    answer: answerFor(sheet, si, qi),
    priorReview: PRIOR_REVIEW_TITLE.test(section.title),
  };
}

export function worksheetPaperInputs(sheet: WorksheetOutput, tier: Tier, fromBankPaper: boolean): PaperQuestionInput[] {
  return sheet.sections.flatMap((section, si) => section.questions.map((_, qi) => worksheetQuestionInput(sheet, si, qi, tier, fromBankPaper)));
}

/**
 * What a question's saved state is keyed by: position, text, answer and options. Editing any of them makes it a new
 * question again (the server still dedups on type and body, so a corrected key on a question already in the bank
 * comes back «already»).
 */
export function paperQuestionKey(index: number, text: string, answer: string | undefined, options: readonly string[] | undefined): string {
  return [index, text, answer ?? '', (options ?? []).join('\u0001')].join('|');
}

export interface PaperSaveCounts { saved: number; already: number; failed: number; rejected: number }

/**
 * A 4xx the server will give again for the same question (it refused it): a retry cannot help. A timeout (408) or a
 * rate limit (429) is a 4xx a later try can get past, so those count as failed like a network error or a 5xx.
 */
export function isPermanentRejection(e: unknown): boolean {
  return e instanceof QuestionBankError && e.status >= 400 && e.status < 500 && e.status !== 408 && e.status !== 429;
}

/** After this many failures in a row the rest are not tried: the network or the server is down, and each try waits. */
export const MAX_CONSECUTIVE_FAILURES = 3;

/**
 * One at a time, in paper order. A request that did not go through (network, 5xx, 408, 429) is counted `failed` and
 * the rest still go, until `MAX_CONSECUTIVE_FAILURES` in a row: then the questions not yet tried count as failed, not
 * as attempted. A permanent 4xx is counted `rejected`: a retry cannot help, so it neither counts toward that stop nor
 * is called a failure. `onOk(position)` is told which questions are now in the bank (saved or already there).
 */
export async function savePaperQuestions(
  questions: readonly { question: BankSaveQuestion }[],
  save: (question: BankSaveQuestion) => Promise<{ created: boolean }>,
  onOk?: (position: number) => void,
): Promise<PaperSaveCounts> {
  const counts: PaperSaveCounts = { saved: 0, already: 0, failed: 0, rejected: 0 };
  let streak = 0;
  for (const [i, { question }] of questions.entries()) {
    if (streak >= MAX_CONSECUTIVE_FAILURES) {
      counts.failed += questions.length - i;
      break;
    }
    try {
      const { created } = await save(question);
      streak = 0;
      if (created) counts.saved += 1;
      else counts.already += 1;
      onOk?.(i);
    } catch (e) {
      if (isPermanentRejection(e)) {
        streak = 0;
        counts.rejected += 1;
      } else {
        streak += 1;
        counts.failed += 1;
      }
    }
  }
  return counts;
}

/**
 * Which message the result earns. `skipped` is what the converter left out plus what the server refused for good (a
 * retry will not help); `failed` is a request that did not go through (a retry may). Everything failed earns the «try
 * again» message alone; nothing that can go in the bank earns the «none» message.
 */
export function paperSaveOutcome(
  counts: PaperSaveCounts,
  skipped: number,
): { kind: 'none' } | { kind: 'failed' } | { kind: 'done'; saved: number; already: number; skipped: number; failed: number } {
  if (counts.saved + counts.already + counts.failed === 0) return { kind: 'none' };
  if (counts.saved + counts.already === 0) return { kind: 'failed' };
  return { kind: 'done', saved: counts.saved, already: counts.already, skipped: skipped + counts.rejected, failed: counts.failed };
}
