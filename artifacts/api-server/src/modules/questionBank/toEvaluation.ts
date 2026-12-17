/**
 * One bank question as the values of a new `evaluation_questions` row (the copy a teacher
 * puts on a draft paper). Pure, so `node --test` loads it; the route does the reading and writing.
 *
 * - The copy is the teacher's (`source: "teacher"`): they chose it, and it was not generated for this paper.
 * - `verification` is always null. A verdict belongs to the question a verifier checked on a paper,
 *   and the bank's own record says how its key was established (`bankKeyBasis`), nothing more.
 * - The grading mode is the registry's for the type, never the bank's (`math_equivalence`
 *   is set on a paper by the verifier pass, not carried from elsewhere).
 * - A book row keeps its book item id, status and citation, marked `generator: "book"`, so
 *   `previousBookItemIds`, the choice-order exemption and the app's book note treat it as the book
 *   question it is. Any other row never spreads its `verification`: for a question saved from a
 *   paper that holds that paper's verifier result, which says nothing about this copy.
 */
import type { BankQuestionRow, CompetencyKey, Difficulty, GradingMode, QuestionType } from "@workspace/db";
import { COMPETENCY_KEYS } from "../assessment/competency.ts";
import { buildRubric } from "../assessment/mockGenerator.ts";
import { QUESTION_TYPES } from "../assessment/questionTypes.ts";

export interface CopyChoice {
  objectiveId?: string;
  competencyKey?: CompetencyKey;
}

export type CopyValues = {
  type: QuestionType;
  body: unknown;
  expectedAnswer: unknown;
  rubric: unknown | null;
  objectiveId: string;
  competencyKey: CompetencyKey;
  marks: string;
  difficulty: Difficulty;
  gradingMode: GradingMode;
  source: "teacher";
  verification: null;
  aiMetadata: Record<string, unknown>;
};

/** Types an AI grader marks against a rubric: one with none gets the generator's. */
const NEEDS_RUBRIC: ReadonlySet<QuestionType> = new Set(["short_answer", "open_ended", "problem_solving"]);

/**
 * What the app's book note reads (`bookCitationAr`…, as `mockGenerator`'s book questions carry them),
 * from the names the catalog row stores them under (`fromBookItem.ts`).
 */
const BOOK_NOTE_KEYS: ReadonlyArray<[from: string, to: string]> = [
  ["citationAr", "bookCitationAr"],
  ["citationEn", "bookCitationEn"],
  ["labelAr", "bookLabelAr"],
  ["labelEn", "bookLabelEn"],
];

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

export function bankRowToEvaluationValues(
  row: BankQuestionRow,
  evaluation: { objectiveIds: string[] },
  choice: CopyChoice,
):
  | { ok: true; values: CopyValues }
  | { ok: false; code: "objective_required" | "competency_required"; error: string } {
  const inScope = (id: string | null | undefined): id is string => !!id && evaluation.objectiveIds.includes(id);
  const objectiveId = inScope(row.objectiveId) ? row.objectiveId : inScope(choice.objectiveId) ? choice.objectiveId : null;
  if (!objectiveId) {
    return {
      ok: false,
      code: "objective_required",
      error: "Choose one of this evaluation's objectives for the question",
    };
  }

  const competencyKey =
    row.competencyKey ?? (choice.competencyKey && COMPETENCY_KEYS.includes(choice.competencyKey) ? choice.competencyKey : null);
  if (!competencyKey) {
    return { ok: false, code: "competency_required", error: "Choose a competency for the question" };
  }

  const marks = Number(row.marks);
  const rubric = row.rubric ?? (NEEDS_RUBRIC.has(row.type) ? buildRubric(competencyKey, marks) : null);

  const bank = { bankQuestionId: row.id, bankKeyBasis: row.keyBasis };
  let aiMetadata: Record<string, unknown>;
  if (row.origin === "book") {
    const stored = isRecord(row.verification) ? row.verification : {};
    const note: Record<string, unknown> = {};
    for (const [from, to] of BOOK_NOTE_KEYS) {
      if (typeof stored[from] === "string") note[to] = stored[from];
    }
    aiMetadata = { ...stored, ...note, generator: "book", ...bank };
  } else {
    aiMetadata = { generator: "bank", ...bank };
  }

  return {
    ok: true,
    values: {
      type: row.type,
      body: row.body,
      expectedAnswer: row.expectedAnswer,
      rubric,
      objectiveId,
      competencyKey,
      marks: marks.toFixed(2),
      difficulty: row.difficulty,
      gradingMode: QUESTION_TYPES[row.type].defaultGradingMode,
      source: "teacher",
      verification: null,
      aiMetadata,
    },
  };
}

/** What the app's book note reads, and the bank's claim about the key: neither holds once the question is rewritten. */
const STALE_AFTER_EDIT = ["bookCitationAr", "bookCitationEn", "bookLabelAr", "bookLabelEn", "bankKeyBasis"];

/**
 * A bank copy's `aiMetadata` after the teacher changes its body, key or rubric; null when there is
 * nothing to change. A copy is `source: "teacher"`, so the edit is not marked by `ai_edited` and the
 * app's book note (`bookItemNote`, which reads `generator === "book"` and the four `book*` keys) would
 * go on citing the book over a question the book never printed. `generator` becomes `bank_edited`;
 * `bookItemId` stays, so `previousBookItemIds` still does not draw that item again, and so does
 * `bankQuestionId` (where the copy came from). A book question the generator drew itself (no
 * `bankQuestionId`) is not a copy and is left alone.
 */
export function aiMetadataAfterEdit(meta: Record<string, unknown> | null | undefined): Record<string, unknown> | null {
  if (!isRecord(meta) || typeof meta["bankQuestionId"] !== "string") return null;
  if (meta["generator"] !== "book" && meta["generator"] !== "bank") return null;
  const out: Record<string, unknown> = { ...meta, generator: "bank_edited" };
  for (const k of STALE_AFTER_EDIT) delete out[k];
  return out;
}
