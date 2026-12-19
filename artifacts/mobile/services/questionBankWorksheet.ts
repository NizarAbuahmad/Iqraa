/**
 * Turns question-bank rows into an ordinary worksheet paper.
 *
 * It calls `quizQuestionFromBank` and maps the result, so a worksheet and a quiz made from the same
 * rows can never disagree about which rows are usable, why one is skipped, or what its key is.
 * The paper carries no provenance flag, no lesson fields and no working: the bank holds none.
 *
 * Pure on purpose: no React Native, no API client, so `node --test` can load it.
 */
import { QUIZ_TYPE_ORDER } from '@workspace/exam-paper';
import type { WorksheetAnswerKeyItem, WorksheetOutput, WorksheetQuestion, WorksheetSection } from './ai/AIService.ts';
import type { BankQuestion } from './questionBank.ts';
import { quizQuestionFromBank, type QuizSkip } from './questionBankQuiz.ts';

export interface BankWorksheet {
  worksheet: WorksheetOutput | null;
  skipped: QuizSkip[];
  eligible: number;
}

type SectionType = 'multiple_choice' | 'short_answer' | 'fill_blank' | 'true_false';

// Wording copied from the offline generator's section titles (module-private there) and pinned by a test.
const ORDINAL_AR = ['أولًا', 'ثانيًا', 'ثالثًا', 'رابعًا'] as const;
const LABEL_AR: Record<SectionType, string> = {
  multiple_choice: 'اختيار متعدد',
  short_answer: 'إجابة قصيرة',
  fill_blank: 'إكمال الفراغات',
  true_false: 'صح أو خطأ',
};
const LABEL_EN: Record<SectionType, string> = {
  multiple_choice: 'Multiple Choice',
  short_answer: 'Short Answer',
  fill_blank: 'Fill in the Blanks',
  true_false: 'True or False',
};
const LETTERS = ['A', 'B', 'C', 'D'] as const;

// The generator's answer space for a written answer, as is.
const ANSWER_SPACE = {
  ar: '\n\nالإجابة:\n_________________________________\n_________________________________',
  en: '\n\nAnswer:\n_________________________________\n_________________________________',
} as const;

// Mirrors the generator's guard: a stem that already has a blank, or its own «الإجابة: ____» line, is answered there.
const ANSWER_LINE = /(?:الإجابة|Answer):\s*_{3,}\s*$/;
function hasBlank(text: string): boolean {
  return ANSWER_LINE.test(text) || /_{3,}/.test(text);
}

function sectionTitle(type: SectionType, place: number, points: number, lang: 'ar' | 'en'): string {
  return lang === 'ar'
    ? `${ORDINAL_AR[place]} – ${LABEL_AR[type]} [${points} نقطة]`
    : `Section ${LETTERS[place]} – ${LABEL_EN[type]} [${points} pts]`;
}

export function bankRowsToWorksheet(
  rows: readonly BankQuestion[],
  opts: { pairLang: 'ar' | 'en'; lang: 'ar' | 'en'; title: string; instructions: string },
): BankWorksheet {
  const byType = new Map<SectionType, WorksheetQuestion[]>();
  const skipped: QuizSkip[] = [];
  let eligible = 0;
  for (const row of rows) {
    const q = quizQuestionFromBank(row, opts.pairLang);
    if (typeof q === 'string') {
      skipped.push({ id: row.id, reason: q });
      continue;
    }
    const type = q.type as SectionType;
    const withSpace = type === 'fill_blank' || type === 'short_answer';
    const wq: WorksheetQuestion = {
      text: withSpace && !hasBlank(q.text) ? q.text + ANSWER_SPACE[opts.lang] : q.text,
      answer: q.correctAnswer,
      points: q.points,
    };
    if (type === 'multiple_choice' || type === 'true_false') wq.options = q.options;
    if (q.visual) wq.visual = q.visual;
    const list = byType.get(type) ?? [];
    list.push(wq);
    byType.set(type, list);
    eligible += 1;
  }
  if (eligible === 0) return { worksheet: null, skipped, eligible: 0 };

  const sections: WorksheetSection[] = [];
  for (const type of QUIZ_TYPE_ORDER as readonly SectionType[]) {
    const questions = byType.get(type);
    if (!questions) continue;
    const total = questions.reduce((s, q) => s + q.points, 0);
    sections.push({ type, title: sectionTitle(type, sections.length, total, opts.lang), questions });
  }
  const answerKey: WorksheetAnswerKeyItem[] = sections
    .flatMap(s => s.questions)
    .map((q, i) => ({ num: i + 1, answer: q.answer as string }));
  return {
    worksheet: { title: opts.title, instructions: opts.instructions, sections, answerKey },
    skipped,
    eligible,
  };
}
