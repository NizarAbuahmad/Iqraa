/**
 * A quiz, as the app generates it, adapted to a worksheet and converted by
 * `convertWorksheet` — one set of rules for what is marked automatically, two
 * front doors. The adapter adds only what the quiz shape needs:
 *
 *  - a multiple-choice key that is a bare letter («ب», «b)») is resolved to
 *    that option's text, but only when no option's text already matches it
 *    (a quiz whose options ARE «أ», «ب», «ج» keeps its key);
 *  - a fill-in whose text carries its own blank (a run of three underscores)
 *    is sent to the teacher: the converter appends a «الإجابة: {{1}}» box of
 *    its own, and an inline blank would show the student two. The converter's
 *    own `BLANK_LINE` rule only catches a line that is *only* a blank;
 *  - the explanation travels as the answer key's working, so it lands in the
 *    teacher's model answer and never in a field a student is shown.
 *
 * Nothing here marks a question verified. A question with no key stops the
 * whole conversion, as for a worksheet.
 */
import { convertWorksheet, type ConvertResult, type WorksheetInput } from "./fromWorksheet.ts";

export interface QuizQuestionInput {
  type: "multiple_choice" | "true_false" | "fill_blank" | "short_answer";
  text: string;
  options?: string[];
  correctAnswer: string;
  points: number;
  explanation?: string;
}

export interface QuizInput {
  questions: QuizQuestionInput[];
}

/** «أ» «ا» «ب» «ج» «د», or a–d, optionally closed by `)` `.` `:` or `-`. */
const LETTER_KEY = /^\s*([أاإبجد]|[a-dA-D])\s*[).:\-]?\s*$/u;
const LETTER_INDEX: Record<string, number> = { أ: 0, ا: 0, إ: 0, ب: 1, ج: 2, د: 3, a: 0, b: 1, c: 2, d: 3 };

const sameText = (a: string, b: string) => a.trim() === b.trim();

export function resolveLetterKey(options: string[], key: string): string {
  if (options.some(o => sameText(o, key))) return key;
  const hit = LETTER_KEY.exec(key);
  if (!hit) return key;
  const index = LETTER_INDEX[hit[1]!.toLowerCase()];
  return index !== undefined && index < options.length ? options[index]! : key;
}

const INLINE_BLANK = /_{3,}/;

export function quizToWorksheet(quiz: QuizInput): WorksheetInput {
  return {
    sections: [{
      questions: quiz.questions.map(q => ({
        text: q.text,
        points: q.points,
        ...(q.options?.length ? { options: q.options } : {}),
        ...(q.type === "fill_blank" && INLINE_BLANK.test(q.text) ? { teacherMarked: true as const } : {}),
      })),
    }],
    answerKey: quiz.questions.map((q, i) => ({
      num: i + 1,
      answer: q.type === "multiple_choice" && q.options?.length ? resolveLetterKey(q.options, q.correctAnswer) : q.correctAnswer,
      ...(q.explanation?.trim() ? { solution: [q.explanation.trim()] } : {}),
    })),
  };
}

export function convertQuiz(quiz: QuizInput, lang: "ar" | "en" = "ar", opts: { firstGrade?: boolean } = {}): ConvertResult {
  return convertWorksheet(quizToWorksheet(quiz), lang, opts);
}
