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
 *  - a choice or true/false question the converter cannot mark automatically
 *    (a key that matches no option, fewer than three options, a true/false key
 *    in words it does not know) stays a teacher-marked item, and its options (or
 *    a «(صح / خطأ)» hint) are written into the prompt so the student can still
 *    answer; the key stays on the teacher's side;
 *  - the explanation travels as the answer key's working, so it lands in the
 *    teacher's model answer and is not shown in the question. A student sees it
 *    only inside that model answer, in the answer review after the sitting
 *    closes, when the teacher releases results and turns solutions on — as for
 *    a worksheet.
 *
 * Nothing here marks a question verified. A question with no key stops the
 * whole conversion, as for a worksheet.
 */
import { optionLetterAr } from "./arabicNotes.ts";
import { convertWorksheet, OPTION_MARKER, type ConvertedQuestion, type ConvertResult, type WorksheetInput } from "./fromWorksheet.ts";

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

/** «أ.» «ب.» … / «A.» «B.» … — the letter the app's exports give an option (`optionLabels.ts`). */
const optionLetter = (i: number, lang: "ar" | "en") => (lang === "ar" ? optionLetterAr(i) : String.fromCharCode(65 + i));
const TRUE_FALSE_HINT = { ar: "(صح / خطأ)", en: "(True / False)" } as const;

/**
 * What a student is told to choose from, written into the prompt. A quiz
 * question's options live only in `options`, never in `text`, so a choice
 * question the converter could not mark automatically (a key that matches no
 * option, fewer than three options) became a teacher-marked short answer whose
 * body was the bare stem — nothing to choose from. A true/false statement
 * whose key is a word the converter does not know («خاطئة») became a bare
 * statement with no question.
 */
function promptWithChoices(q: QuizQuestionInput, prompt: string, lang: "ar" | "en"): string {
  if (q.type === "true_false") return `${prompt}\n${TRUE_FALSE_HINT[lang]}`;
  const lines = (q.options ?? []).map((o, i) => `${optionLetter(i, lang)}. ${o.replace(OPTION_MARKER, "").trim()}`);
  return [prompt, ...lines].join("\n");
}

export function convertQuiz(quiz: QuizInput, lang: "ar" | "en" = "ar", opts: { firstGrade?: boolean } = {}): ConvertResult {
  const result = convertWorksheet(quizToWorksheet(quiz), lang, opts);
  if (!result.ok) return result;
  // One section, so the converted questions are the quiz's, in order.
  const questions = result.questions.map((c, i): ConvertedQuestion => {
    const source = quiz.questions[i]!;
    const chooses = source.type === "true_false" || (source.options?.length ?? 0) > 0;
    // Only a body that holds a `prompt` fell to the teacher (a short answer, or
    // Grade 1's practical task); a converted choice question is left untouched.
    if (!chooses || c.type === "multiple_choice" || c.type === "true_false" || typeof c.body["prompt"] !== "string") return c;
    return { ...c, body: { ...c.body, prompt: promptWithChoices(source, c.body["prompt"], lang) } };
  });
  return { ...result, questions };
}
