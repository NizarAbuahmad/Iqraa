/**
 * Turn untrusted JSON into a question the bank may store.
 *
 * Pure on purpose (no DB, no `@workspace/db` value import): a route hands this
 * whatever a client posted, and what comes out is built key by key from a
 * whitelist, so nothing the client invented (`visual`, `evil`, a stray answer
 * field) can ride along into a row that is later shown to other teachers.
 *
 * Strings are cleaned the way `clean()` in `lib/remedial.ts` cleans them
 * (control and bidi characters out, trimmed) but without its quote-stripping
 * or truncation: a question may quote, and a too-long one is refused rather
 * than silently cut in half.
 *
 * Then the registry's own validator has the last word, so a bank question is
 * held to exactly what an evaluation question is.
 */
import type { Difficulty, QuestionType } from "@workspace/db";
import { QUESTION_TYPES } from "../assessment/questionTypes.ts";

/** `read_aloud` keeps its key in the passage and `dictation` has two modes; neither is a bank item yet. */
export const SAVEABLE_TYPES: readonly QuestionType[] = [
  "multiple_choice",
  "true_false",
  "matching",
  "fill_blank",
  "short_answer",
  "open_ended",
  "problem_solving",
  "practical_task",
];

export interface RebuiltQuestion {
  type: QuestionType;
  body: Record<string, unknown>;
  expectedAnswer: Record<string, unknown>;
  rubric: Record<string, unknown> | null;
  difficulty: Difficulty;
  marks: number;
}

export type RebuildResult =
  | { ok: true; value: RebuiltQuestion }
  | { ok: false; error: string; code: "type_not_supported" | "invalid_question" | "too_large" };

const MAX_TEXT = 4000;
const MAX_ID = 100;
const MAX_LIST = 20;
const MAX_ITEM_TEXT = 500;
const MAX_STRUCT = 12;
const MAX_RUBRIC_BYTES = 8 * 1024;
const MAX_RUBRIC_DEPTH = 6;
const MAX_MARKS = 20;
const DIFFICULTIES: readonly Difficulty[] = ["basic", "standard", "advanced"];

class Rejected extends Error {
  readonly code: "invalid_question" | "too_large";
  constructor(code: "invalid_question" | "too_large", message: string) {
    super(message);
    this.code = code;
  }
}

// Control characters other than \n, and the bidi marks / embeddings / isolates.
const STRIP = /[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/gu;

function cleanText(v: unknown, max = MAX_TEXT): string {
  if (typeof v !== "string") return "";
  const out = v.replace(STRIP, "").trim();
  if (out.length > max) throw new Rejected("too_large", `Text is longer than ${max} characters`);
  return out;
}

const obj = (v: unknown): Record<string, unknown> =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};

function list(v: unknown, max = MAX_LIST): unknown[] {
  if (!Array.isArray(v)) return [];
  if (v.length > max) throw new Rejected("too_large", `A list has more than ${max} entries`);
  return v;
}

const texts = (v: unknown): string[] => list(v).map(x => cleanText(x, MAX_ITEM_TEXT)).filter(Boolean);

const idText = (v: unknown, textKey = "text") => {
  const o = obj(v);
  return { id: cleanText(o["id"], MAX_ID), [textKey]: cleanText(o[textKey], MAX_ITEM_TEXT) };
};

type Builder = (body: Record<string, unknown>, answer: Record<string, unknown>) => {
  body: Record<string, unknown>;
  expectedAnswer: Record<string, unknown>;
};

const open = (extraBody: string[]): Builder => (body, answer) => {
  const outBody: Record<string, unknown> = { prompt: cleanText(body["prompt"]) };
  for (const k of extraBody) {
    const t = cleanText(body[k]);
    if (t) outBody[k] = t;
  }
  return {
    body: outBody,
    expectedAnswer: { modelAnswer: cleanText(answer["modelAnswer"]), keyConcepts: texts(answer["keyConcepts"]) },
  };
};

const BUILDERS: Partial<Record<QuestionType, Builder>> = {
  multiple_choice: (body, answer) => ({
    body: {
      stem: cleanText(body["stem"]),
      ...(body["multiSelect"] === true ? { multiSelect: true } : {}),
      options: list(body["options"], MAX_STRUCT).map(o => idText(o)),
    },
    expectedAnswer: { optionIds: list(answer["optionIds"]).map(i => cleanText(i, MAX_ID)).filter(Boolean) },
  }),
  true_false: (body, answer) => ({
    body: { statement: cleanText(body["statement"]) },
    // Not coerced: a missing or stringly "true" must reach the validator as-is.
    expectedAnswer: { value: answer["value"] },
  }),
  matching: (body, answer) => {
    const stem = cleanText(body["stem"]);
    return {
      body: {
        ...(stem ? { stem } : {}),
        left: list(body["left"], MAX_STRUCT).map(o => idText(o)),
        right: list(body["right"], MAX_STRUCT).map(o => idText(o)),
      },
      expectedAnswer: {
        pairs: list(answer["pairs"], MAX_STRUCT).map(p => {
          const o = obj(p);
          return { left: cleanText(o["left"], MAX_ID), right: cleanText(o["right"], MAX_ID) };
        }),
      },
    };
  },
  fill_blank: (body, answer) => ({
    body: { template: cleanText(body["template"]) },
    expectedAnswer: {
      blanks: list(answer["blanks"], MAX_STRUCT).map(b => ({ accept: texts(obj(b)["accept"]) })),
    },
  }),
  short_answer: open([]),
  open_ended: open([]),
  problem_solving: open(["scenario"]),
  practical_task: (body, answer) => ({
    body: {
      prompt: cleanText(body["prompt"]),
      materials: texts(body["materials"]),
      steps: texts(body["steps"]),
      submission: "text",
    },
    expectedAnswer: { successCriteria: texts(answer["successCriteria"]) },
  }),
};

/** Deep copy of plain JSON with every string cleaned; anything else (functions, undefined) is dropped. */
function cleanJson(v: unknown, depth: number): unknown {
  if (typeof v === "string") return cleanText(v);
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v === "boolean" || v === null) return v;
  if (depth >= MAX_RUBRIC_DEPTH) throw new Rejected("too_large", "Rubric is nested too deeply");
  if (Array.isArray(v)) return v.map(x => cleanJson(x, depth + 1));
  if (v && typeof v === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, val] of Object.entries(v)) {
      if (val === undefined) continue;
      const key = cleanText(k, MAX_ID);
      if (key === "__proto__" || key === "constructor" || key === "prototype") continue;
      out[key] = cleanJson(val, depth + 1);
    }
    return out;
  }
  return null;
}

function rebuildRubric(raw: unknown): Record<string, unknown> | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  // Depth-limited copy first: stringifying a hostile 20,000-deep object overflows the stack.
  const cleaned = cleanJson(raw, 0) as Record<string, unknown>;
  if (Buffer.byteLength(JSON.stringify(cleaned), "utf8") > MAX_RUBRIC_BYTES) {
    throw new Rejected("too_large", "Rubric is larger than 8 KB");
  }
  return cleaned;
}

function rebuildMarks(raw: unknown): number {
  if (raw === undefined) return 1;
  if (typeof raw !== "number" || !Number.isFinite(raw)) {
    throw new Rejected("invalid_question", "Marks must be a number");
  }
  const marks = Math.round(raw * 100) / 100;
  if (marks <= 0 || marks > MAX_MARKS) {
    throw new Rejected("invalid_question", `Marks must be above 0 and at most ${MAX_MARKS}`);
  }
  return marks;
}

/** Never throws: any unexpected failure on hostile input is an invalid question. */
export function rebuildQuestion(raw: unknown): RebuildResult {
  try {
    return rebuildUnsafe(raw);
  } catch {
    return { ok: false, code: "invalid_question", error: "Question could not be read" };
  }
}

function rebuildUnsafe(raw: unknown): RebuildResult {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, code: "invalid_question", error: "Question must be an object" };
  }
  const input = raw as Record<string, unknown>;
  const type = input["type"];
  const builder = typeof type === "string" && (SAVEABLE_TYPES as readonly string[]).includes(type)
    ? BUILDERS[type as QuestionType]
    : undefined;
  if (!builder) {
    return { ok: false, code: "type_not_supported", error: "This question type cannot be saved to the bank" };
  }
  const qType = type as QuestionType;

  try {
    const { body, expectedAnswer } = builder(obj(input["body"]), obj(input["expectedAnswer"]));
    const rubric = rebuildRubric(input["rubric"]);
    const marks = rebuildMarks(input["marks"]);
    const difficulty = DIFFICULTIES.find(d => d === input["difficulty"]) ?? "standard";

    const problems = QUESTION_TYPES[qType].validate({ type: qType, body, expectedAnswer, rubric });
    if (problems.length > 0) {
      return { ok: false, code: "invalid_question", error: problems.join("; ") };
    }
    return { ok: true, value: { type: qType, body, expectedAnswer, rubric, difficulty, marks } };
  } catch (e) {
    if (e instanceof Rejected) return { ok: false, code: e.code, error: e.message };
    return { ok: false, code: "invalid_question", error: "Question could not be read" };
  }
}
