/**
 * What a re-check paper («اختبار قصير للتحقق») is made of.
 *
 * A retest is an ordinary evaluation that remembers the one it follows, so the
 * only decisions that are its own are: which objectives, how many questions,
 * and which question types. They live here, with no database, so they run
 * under `node --test` (design: docs/superpowers/specs/2026-12-05-gap-retest-loop-design.md).
 */
import type { QuestionType } from "@workspace/db";
import { evaluationTypesForGrade } from "@workspace/exam-paper";
import type { ObjectiveScore } from "./scoring.ts";
import { moduleFor } from "./questionTypes.ts";

/** The same cap `recommend.ts` puts on the gap recommendations the teacher sees. */
export const MAX_RETEST_OBJECTIVES = 3;
/** About two questions an objective at the cap. Editable on the draft. */
export const RETEST_DEFAULT_COUNT = 6;
export const RETEST_MAX_COUNT = 20;

/**
 * The draft's title. Placeholder wording until a native Arabic speaker has chosen
 * the name of this feature (design decision 6), so it is one constant to change.
 */
export const RETEST_TITLE_AR = "اختبار قصير للتحقق";
export const RETEST_TITLE_EN = "Quick re-check";

/**
 * Types a retest may use: the ones that mark themselves. A paper that needs the
 * teacher at a desk would not close the loop on its own. Whether each one really
 * marks without the teacher is read from the type registry, not assumed.
 */
const SELF_MARKING_CANDIDATES: readonly QuestionType[] = [
  "multiple_choice",
  "true_false",
  "fill_blank",
  "matching",
];

export function retestTypes(gradeId: string): QuestionType[] {
  const selfMarking = SELF_MARKING_CANDIDATES.filter(
    t => moduleFor(t)?.defaultGradingMode === "deterministic",
  );
  // Grade 1 narrows it further (no written answers) — the same rule the exam builder applies.
  return evaluationTypesForGrade(gradeId, selfMarking);
}

export type RetestObjectives =
  | { ok: true; objectiveIds: string[] }
  | { ok: false; code: "no_gaps" | "unknown_objective" | "too_many_objectives"; error: string };

/**
 * The objectives a retest covers. Default: the class's top gaps (already ordered
 * by marks lost), at most three. When the teacher names some, each must be one
 * the source paper actually tested — a retest can only re-check what was asked.
 */
export function chooseRetestObjectives(
  gaps: readonly Pick<ObjectiveScore, "objectiveId">[],
  sourceObjectiveIds: readonly string[],
  requested?: readonly string[],
): RetestObjectives {
  if (requested === undefined) {
    const ids = [...new Set(gaps.map(g => g.objectiveId))].slice(0, MAX_RETEST_OBJECTIVES);
    return ids.length > 0
      ? { ok: true, objectiveIds: ids }
      : { ok: false, code: "no_gaps", error: "The class has no gaps to re-check" };
  }
  const ids = [...new Set(requested)];
  if (ids.length === 0) {
    return { ok: false, code: "no_gaps", error: "Pick at least one objective to re-check" };
  }
  if (ids.length > MAX_RETEST_OBJECTIVES) {
    return {
      ok: false,
      code: "too_many_objectives",
      error: `A re-check covers at most ${MAX_RETEST_OBJECTIVES} objectives`,
    };
  }
  const known = new Set(sourceObjectiveIds);
  if (ids.some(id => !known.has(id))) {
    return {
      ok: false,
      code: "unknown_objective",
      error: "Every objective must be one the original exam tested",
    };
  }
  return { ok: true, objectiveIds: ids };
}

/** A draft already made for these objectives is the same paper: a double tap must not make two. */
export function sameObjectives(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  const left = [...a].sort();
  const right = [...b].sort();
  return left.every((id, i) => id === right[i]);
}
