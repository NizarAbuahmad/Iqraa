/**
 * Reads the bodies of the bank's write routes. Pure, so the shapes are unit-tested.
 *
 * Each parser reads only the keys it names. Anything else a client sends (`keyBasis`, `key_basis`,
 * `verification`, `status`, `visibility`, `ownerId`…) is never looked at: the server decides those.
 */
import type { CompetencyKey, Difficulty } from "@workspace/db";

export type Parsed<T> = { ok: true; value: T } | { ok: false; error: string; code: string };

const MAX_LESSON_ID = 100;
const MAX_OBJECTIVE_ID = 100;
const MAX_MARKS = 20;
const DIFFICULTIES: readonly Difficulty[] = ["basic", "standard", "advanced"];
const COMPETENCIES: readonly CompetencyKey[] = ["knowledge", "understanding", "application", "critical_thinking"];

const bad = <T>(error: string, code = "invalid_request"): Parsed<T> => ({ ok: false, error, code });

const obj = (v: unknown): Record<string, unknown> | null =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;

export function isLessonId(v: unknown): v is string {
  return typeof v === "string" && v.trim().length > 0 && v.length <= MAX_LESSON_ID;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Checked before any query: Postgres answers a malformed uuid with 22P02, which would be a 500. */
export function isUuid(v: unknown): v is string {
  return typeof v === "string" && UUID_RE.test(v);
}

export type SaveBody =
  | { from: "evaluation_question"; evaluationQuestionId: string; lessonId: string }
  | { from: "content"; origin: "typed" | "saved_from_paper"; lessonId: string; question: unknown };

export function parseSaveBody(raw: unknown): Parsed<SaveBody> {
  const b = obj(raw);
  if (!b) return bad("Body must be an object");
  const lessonId = b["lessonId"];
  if (!isLessonId(lessonId)) return bad("lessonId must be a non-empty string of at most 100 characters");
  if (b["evaluationQuestionId"] !== undefined) {
    const id = b["evaluationQuestionId"];
    if (!isUuid(id)) return bad("evaluationQuestionId must be a question id");
    return { ok: true, value: { from: "evaluation_question", evaluationQuestionId: id, lessonId } };
  }
  if (b["question"] === undefined) return bad("Send evaluationQuestionId or question");
  // Only an explicit "typed" is the teacher's own key; anything else is a paper's question the server cannot vouch for.
  const origin = b["origin"] === "typed" ? "typed" : "saved_from_paper";
  return { ok: true, value: { from: "content", origin, lessonId, question: b["question"] } };
}

export interface PatchBody {
  difficulty?: Difficulty;
  marks?: number;
  objectiveId?: string | null;
  competencyKey?: CompetencyKey | null;
}

export function parsePatchBody(raw: unknown): Parsed<PatchBody> {
  const b = obj(raw);
  if (!b) return bad("Body must be an object");
  const out: PatchBody = {};
  if (b["difficulty"] !== undefined) {
    const d = DIFFICULTIES.find(x => x === b["difficulty"]);
    if (!d) return bad("difficulty must be basic, standard or advanced");
    out.difficulty = d;
  }
  if (b["marks"] !== undefined) {
    const m = b["marks"];
    if (typeof m !== "number" || !Number.isFinite(m)) return bad("marks must be a number");
    const marks = Math.round(m * 100) / 100;
    if (marks <= 0 || marks > MAX_MARKS) return bad(`marks must be above 0 and at most ${MAX_MARKS}`);
    out.marks = marks;
  }
  if (b["objectiveId"] !== undefined) {
    const o = b["objectiveId"];
    if (o !== null && (typeof o !== "string" || o.trim().length === 0 || o.length > MAX_OBJECTIVE_ID)) {
      return bad("objectiveId must be an objective id or null");
    }
    out.objectiveId = o === null ? null : o.trim();
  }
  if (b["competencyKey"] !== undefined) {
    const c = b["competencyKey"];
    const key = COMPETENCIES.find(x => x === c);
    if (c !== null && !key) return bad("competencyKey must be a competency or null");
    out.competencyKey = c === null ? null : key!;
  }
  if (Object.keys(out).length === 0) return bad("Nothing to change: send difficulty, marks, objectiveId or competencyKey");
  return { ok: true, value: out };
}
