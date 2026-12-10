/**
 * The body of `POST /evaluations/from-quiz`, checked before anything is looked
 * up or stored. The quiz comes from the app as JSON a teacher may have edited,
 * so nothing in it is trusted: each question is rebuilt field by field, which
 * also drops whatever else the client sent along (a `verified` claim, a
 * `teacherMarked` flag — only the adapter in `fromQuiz.ts` may set that).
 */
import type { QuizInput, QuizQuestionInput } from "./fromQuiz.ts";

/** The same ceiling every other evaluation route holds. */
const MAX_QUESTIONS = 50;
const MAX_OPTIONS = 10;
const MAX_EXPLANATION_CHARS = 1500;
const TYPES: readonly QuizQuestionInput["type"][] = ["multiple_choice", "true_false", "fill_blank", "short_answer"];

export interface QuizRequest {
  quiz: QuizInput;
  objectiveId: string;
  classGroupId: string;
  title: string;
  language: "ar" | "en";
}

type Parsed = { ok: true; value: QuizRequest } | { ok: false; error: string };

const text = (v: unknown): string => (typeof v === "string" ? v.trim() : "");
const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

export function parseQuizRequest(body: unknown): Parsed {
  if (!isObject(body) || !isObject(body["quiz"])) return { ok: false, error: "A quiz is required" };
  const quiz = body["quiz"];
  const raw = Array.isArray(quiz["questions"]) ? quiz["questions"] : [];
  if (raw.length === 0) return { ok: false, error: "The quiz has no questions" };
  if (raw.length > MAX_QUESTIONS) return { ok: false, error: `An evaluation may hold ${MAX_QUESTIONS} questions` };

  const questions: QuizQuestionInput[] = [];
  for (const q of raw) {
    if (!isObject(q)) return { ok: false, error: "A question is not an object" };
    const type = TYPES.find(t => t === q["type"]);
    if (!type) return { ok: false, error: "A question has an unknown type" };
    if (!text(q["text"])) return { ok: false, error: "A question has no text" };
    const points = Number(q["points"]);
    if (!Number.isFinite(points)) return { ok: false, error: "A question's points are not a number" };
    const options = q["options"];
    if (options !== undefined && (!Array.isArray(options) || options.length > MAX_OPTIONS || options.some(o => typeof o !== "string"))) {
      return { ok: false, error: "A question's options are not a short list of text" };
    }
    const explanation = text(q["explanation"]).slice(0, MAX_EXPLANATION_CHARS);
    questions.push({
      type,
      text: text(q["text"]),
      ...(Array.isArray(options) && options.length ? { options: options as string[] } : {}),
      correctAnswer: text(q["correctAnswer"]),
      points,
      ...(explanation ? { explanation } : {}),
    });
  }

  const objectiveId = text(body["objectiveId"]);
  if (!objectiveId) return { ok: false, error: "Pick the objective this quiz covers" };
  const classGroupId = text(body["classGroupId"]);
  if (!classGroupId) return { ok: false, error: "Pick a class" };

  return {
    ok: true,
    value: {
      quiz: { questions },
      objectiveId,
      classGroupId,
      title: text(quiz["title"]),
      language: body["language"] === "en" ? "en" : "ar",
    },
  };
}
