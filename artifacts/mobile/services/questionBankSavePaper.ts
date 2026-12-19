/**
 * What the «احفظ أسئلة الورقة في بنكي» action needs besides the converter: the paper's questions as converter inputs,
 * the sequential save with its counts, and which message those counts earn. Pure (no React Native, no API client:
 * the save call is passed in) so `node --test` can load it.
 *
 * Nothing here says a saved question was checked. The server stores a paper's question as unchecked, and the
 * messages only say it is now in the teacher's bank.
 */
import type { QuizQuestion, WorksheetOutput } from './ai/AIService.ts';
import type { BankSaveQuestion, PaperQuestionInput } from './questionBankFromPaper.ts';

type Tier = PaperQuestionInput['tier'];

/** The picker's difficulty value as the bank's tier; the quiz's «متنوع» has no single tier and is standard. */
export function paperTier(difficulty: string): Tier {
  return difficulty === 'easy' || difficulty === 'hard' ? difficulty : 'medium';
}

export function quizPaperInputs(questions: readonly QuizQuestion[], tier: Tier): PaperQuestionInput[] {
  return questions.map(question => ({ kind: 'quiz' as const, question, tier }));
}

/**
 * A worksheet question does not carry its type; its section does. A mixed or word-problem section says nothing
 * about one question, so that question is read from its own shape; a structured question (match, order…) names
 * its own kind so the converter skips it instead of reading its plain-text twin as a written answer.
 */
export function worksheetPaperInputs(sheet: WorksheetOutput, tier: Tier, fromBankPaper: boolean): PaperQuestionInput[] {
  return sheet.sections.flatMap(section =>
    section.questions.map(question => {
      const sectionType = question.format
        ? question.format.kind
        : section.type === 'mixed' || section.type === 'word_problem' ? undefined : section.type;
      return { kind: 'worksheet' as const, question, tier, sectionType, fromBankPaper };
    }),
  );
}

export interface PaperSaveCounts { saved: number; already: number; failed: number }

/** After this many failures in a row the rest are not tried: the network or the server is down, and each try waits. */
export const MAX_CONSECUTIVE_FAILURES = 3;

/**
 * One at a time, in paper order. A failure on one question is counted and the rest still go, until
 * `MAX_CONSECUTIVE_FAILURES` in a row: then the questions not yet tried count as failed, not as attempted.
 */
export async function savePaperQuestions(
  questions: readonly { question: BankSaveQuestion }[],
  save: (question: BankSaveQuestion) => Promise<{ created: boolean }>,
): Promise<PaperSaveCounts> {
  const counts: PaperSaveCounts = { saved: 0, already: 0, failed: 0 };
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
    } catch {
      streak += 1;
      counts.failed += 1;
    }
  }
  return counts;
}

/**
 * Which message the result earns. `skipped` is what the converter left out (a retry will not help); `failed` is a
 * request that did not go through (a retry may). Everything failed earns the «try again» message alone.
 */
export function paperSaveOutcome(
  counts: PaperSaveCounts,
  skipped: number,
): { kind: 'none' } | { kind: 'failed' } | { kind: 'done'; saved: number; already: number; skipped: number; failed: number } {
  if (counts.saved + counts.already + counts.failed === 0) return { kind: 'none' };
  if (counts.saved + counts.already === 0) return { kind: 'failed' };
  return { kind: 'done', saved: counts.saved, already: counts.already, skipped, failed: counts.failed };
}
