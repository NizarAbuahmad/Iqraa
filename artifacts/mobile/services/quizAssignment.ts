/**
 * Sending a quiz to a class as a digital exam: what leaves the phone.
 *
 * The server rebuilds every field (`parseQuizRequest`) and decides what is marked
 * automatically (`fromQuiz.ts`), so nothing smart is done here. The class and
 * objective pickers are the worksheet's — `classesForSend` and
 * `lessonObjectivesForSend` in `worksheetAssignment.ts` — and are not copied.
 * Left behind on purpose: the question ids, the «from the bank» flag, lesson
 * codes, the pooling id and the provenance. No verified badge travels: an
 * exam's keys are checked by the exam, never by what the quiz screen showed.
 *
 * Pure: loaded by `node --test`.
 */
import type { QuizOutput, QuizQuestion } from './ai/AIService.ts';

export interface QuizSendBody {
  title: string;
  questions: {
    type: QuizQuestion['type'];
    text: string;
    options?: string[];
    correctAnswer: string;
    points: number;
    explanation?: string;
  }[];
}

export function quizSendPayload(quiz: QuizOutput): QuizSendBody {
  return {
    title: quiz.title,
    questions: quiz.questions.map(q => ({
      type: q.type,
      text: q.text,
      ...(q.options?.length ? { options: q.options } : {}),
      correctAnswer: q.correctAnswer,
      points: q.points,
      ...(q.explanation?.trim() ? { explanation: q.explanation } : {}),
    })),
  };
}
